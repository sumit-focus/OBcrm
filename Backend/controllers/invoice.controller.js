const Invoice = require('../models/Invoice');
const Applicant = require('../models/Applicant');
const Student = require('../models/Student');
const Company = require('../models/Company');
const AuditLog = require('../models/AuditLog');
const PDFService = require('../utils/PDFService');
const EmailService = require('../utils/EmailService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const mongoose = require('mongoose');
const { buildScopedClause, mergeFiltersWithAnd } = require('../services/accessControl.service');

const getScopedInvoiceFilter = async (req, extra = {}) =>
  mergeFiltersWithAnd(
    { companyId: new mongoose.Types.ObjectId(req.companyId) },
    await buildScopedClause(req.user, 'accounting', {
      branchField: 'branchId',
      creatorFields: ['createdByUser'],
      ownerFields: [],
    }),
    extra
  );

const syncApplicantFeeStatus = async (invoice) => {
  if (!invoice?.applicantId) {
    return;
  }

  const relatedInvoices = await Invoice.find({
    companyId: invoice.companyId,
    applicantId: invoice.applicantId,
    status: { $ne: 'void' },
  })
    .select('status')
    .lean();

  const nextFeeStatus = relatedInvoices.some((entry) => entry.status === 'paid')
    ? 'paid'
    : 'pending';

  await Applicant.findOneAndUpdate(
    {
      _id: invoice.applicantId,
      companyId: invoice.companyId,
    },
    {
      $set: {
        'applicationFee.status': nextFeeStatus,
      },
    }
  );
};

const generateUniqueInvoiceNumber = async () => {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const yearlyCount = await Invoice.countDocuments({
    invoiceNumber: { $regex: `^${escapedPrefix}` },
  });

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const invoiceNumber = `${prefix}${String(yearlyCount + attempt + 1).padStart(4, '0')}`;
    const existing = await Invoice.findOne({ invoiceNumber }).select('_id').lean();
    if (!existing) {
      return invoiceNumber;
    }
  }

  return `${prefix}${Date.now().toString().slice(-8)}`;
};

const createInvoiceRecord = async (payload) => {
  let lastError = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await Invoice.create({
        ...payload,
        invoiceNumber: await generateUniqueInvoiceNumber(),
      });
    } catch (error) {
      lastError = error;
      if (error?.code !== 11000 || !String(error?.message || '').includes('invoiceNumber')) {
        throw error;
      }
    }
  }

  throw lastError || new Error('Failed to generate a unique invoice number');
};

exports.createInvoice = async (req, res) => {
  try {
    const {
      studentId,
      applicantId,
      items,
      subTotal,
      taxPercentage,
      totalAmount,
      currency,
      dueDate,
    } = req.body;
    const companyObjectId = new mongoose.Types.ObjectId(req.companyId);

    const student = await Student.findOne({ _id: studentId, companyId: companyObjectId });
    if (!student) return sendError(res, 404, 'Student not found');

    const invoice = await createInvoiceRecord({
      companyId: req.companyId,
      branchId: student.branchId,
      createdByUser: req.user?._id,
      studentId,
      applicantId,
      items,
      subTotal,
      tax: { percentage: taxPercentage, amount: (subTotal * taxPercentage) / 100 },
      totalAmount,
      currency,
      dueDate,
      status: 'draft',
    });

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'create',
      resource: 'invoice',
      resourceId: invoice._id,
      resourceName: invoice.invoiceNumber,
    });

    await syncApplicantFeeStatus(invoice);

    return sendSuccess(res, 201, 'Invoice created successfully', invoice);
  } catch (error) {
    return sendError(res, 400, 'Failed to create invoice', error.message);
  }
};

exports.sendInvoiceEmail = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await Invoice.findOne(await getScopedInvoiceFilter(req, { _id: id })).populate(
      'studentId'
    );
    if (!invoice) return sendError(res, 404, 'Invoice not found');

    const student = invoice.studentId;
    const company = await Company.findById(req.companyId);
    if (!company) return sendError(res, 404, 'Company context not found');

    // 1. Generate PDF
    const pdfPath = await PDFService.generateInvoicePDF(invoice, student, company);

    // 2. Send Email
    const emailData = {
      invoiceNumber: invoice.invoiceNumber,
      studentName: student.fullName,
      totalAmount: invoice.totalAmount,
      currency: invoice.currency,
      dueDate: new Date(invoice.dueDate).toLocaleDateString(),
      companyName: company.name,
    };

    await EmailService.sendInvoice(student.email, emailData, pdfPath);

    // 3. Update status to 'sent'
    invoice.status = 'sent';
    await invoice.save();

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'update',
      resource: 'invoice',
      resourceId: invoice._id,
      resourceName: invoice.invoiceNumber,
      metadata: { action: 'email_sent' },
    });

    return sendSuccess(res, 200, 'Invoice email sent successfully');
  } catch (error) {
    console.error('Email send error:', error);
    return sendError(res, 500, 'Failed to send invoice email', error.message);
  }
};

exports.getInvoices = async (req, res) => {
  try {
    const invoices = await Invoice.find(await getScopedInvoiceFilter(req))
      .populate('studentId')
      .sort({ createdAt: -1 });
    return sendSuccess(res, 200, 'Invoices retrieved successfully', invoices);
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch invoices', error.message);
  }
};

exports.updateInvoiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, paymentMethod } = req.body;
    const invoice = await Invoice.findOne(await getScopedInvoiceFilter(req, { _id: id }));
    if (!invoice) return sendError(res, 404, 'Invoice not found');

    const oldStatus = invoice.status;
    invoice.status = status;
    if (status === 'paid') {
      invoice.paidAt = new Date();
      invoice.paymentMethod = paymentMethod;
    }
    await invoice.save();
    await syncApplicantFeeStatus(invoice);

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'update',
      resource: 'invoice',
      resourceId: invoice._id,
      resourceName: invoice.invoiceNumber,
      changes: { before: { status: oldStatus }, after: { status } },
    });

    return sendSuccess(res, 200, 'Invoice status updated', invoice);
  } catch (error) {
    return sendError(res, 400, 'Failed to update invoice status', error.message);
  }
};
