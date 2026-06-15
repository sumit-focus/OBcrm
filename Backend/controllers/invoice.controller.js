const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Applicant = require('../models/Applicant');
const Student = require('../models/Student');
const Company = require('../models/Company');
const Commission = require('../models/Commission');
const AuditLog = require('../models/AuditLog');
const PDFService = require('../utils/PDFService');
const EmailService = require('../utils/EmailService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { buildScopedClause, mergeFiltersWithAnd } = require('../services/accessControl.service');
const {
  getEffectiveSubscription,
  isSubscriptionActive,
} = require('../services/subscription.service');

const ensureActiveSubscription = async (req) => {
  // The protect middleware caches subscription status for ~5s. Re-fetch here so a tenant
  // that just lapsed cannot keep raising fresh invoices through the cache window.
  const subscription = await getEffectiveSubscription(req.companyId, { includeUsage: false });
  return isSubscriptionActive(subscription);
};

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

const roundCurrency = (value) => {
  const amount = Number(value || 0);
  return Math.round(amount * 100) / 100;
};

const toPaymentDate = (value) => {
  const parsedDate = value ? new Date(value) : new Date();
  return Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
};

const getSortedPayments = (payments = []) =>
  [...payments]
    .filter((payment) => Number(payment?.amount || 0) > 0)
    .sort(
      (left, right) =>
        new Date(left.paidAt || left.createdAt || 0).getTime() -
        new Date(right.paidAt || right.createdAt || 0).getTime()
    );

const applyInvoiceLedger = (invoice, { preserveNonPaymentStatus = true } = {}) => {
  const payments = getSortedPayments(invoice.payments || []);
  const totalAmount = roundCurrency(invoice.totalAmount || 0);
  const currentStatus = String(invoice.status || 'draft');
  const rawPaidAmount = roundCurrency(
    payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
  );
  const paidAmount =
    rawPaidAmount > 0 || currentStatus !== 'paid' ? rawPaidAmount : totalAmount;
  const balanceAmount = Math.max(roundCurrency(totalAmount - paidAmount), 0);
  const latestPayment = payments[payments.length - 1] || null;

  invoice.paidAmount = paidAmount;
  invoice.balanceAmount = balanceAmount;
  invoice.lastPaymentAt = latestPayment?.paidAt || latestPayment?.createdAt || null;

  if (latestPayment?.paymentMethod) {
    invoice.paymentMethod = latestPayment.paymentMethod;
  }

  if (String(invoice.status || '') === 'void') {
    invoice.paidAt = null;
    return invoice;
  }

  if (totalAmount > 0 && balanceAmount <= 0) {
    invoice.status = 'paid';
    invoice.paidAt = latestPayment?.paidAt || latestPayment?.createdAt || new Date();
    return invoice;
  }

  if (paidAmount > 0) {
    invoice.status = 'partially-paid';
    invoice.paidAt = null;
    return invoice;
  }

  if (!preserveNonPaymentStatus || !['sent', 'overdue'].includes(String(invoice.status || ''))) {
    invoice.status = 'draft';
  }

  invoice.paidAt = null;
  return invoice;
};

const serializeInvoice = (invoice) => {
  const plainInvoice = invoice?.toObject ? invoice.toObject() : { ...invoice };
  const payments = getSortedPayments(plainInvoice.payments || []).map((payment) => ({
    ...payment,
    amount: roundCurrency(payment.amount),
  }));
  const totalAmount = roundCurrency(plainInvoice.totalAmount || 0);
  const rawPaidAmount = roundCurrency(
    payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
  );
  const paidAmount =
    rawPaidAmount > 0 || String(plainInvoice.status || 'draft') !== 'paid'
      ? rawPaidAmount
      : totalAmount;
  const balanceAmount = Math.max(roundCurrency(totalAmount - paidAmount), 0);
  const latestPayment = payments[payments.length - 1] || null;
  const currentStatus = String(plainInvoice.status || 'draft');

  let status = currentStatus;
  if (currentStatus !== 'void') {
    if (totalAmount > 0 && balanceAmount <= 0) {
      status = 'paid';
    } else if (paidAmount > 0) {
      status = 'partially-paid';
    }
  }

  return {
    ...plainInvoice,
    totalAmount,
    paidAmount,
    balanceAmount,
    status,
    payments,
    lastPaymentAt: latestPayment?.paidAt || latestPayment?.createdAt || plainInvoice.lastPaymentAt || null,
    paidAt:
      status === 'paid'
        ? latestPayment?.paidAt || latestPayment?.createdAt || plainInvoice.paidAt || null
        : null,
    paymentMethod: latestPayment?.paymentMethod || plainInvoice.paymentMethod || '',
  };
};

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
      notes,
    } = req.body;
    const companyObjectId = new mongoose.Types.ObjectId(req.companyId);

    if (!(await ensureActiveSubscription(req))) {
      return sendError(
        res,
        402,
        'Subscription is inactive. Please reactivate billing before creating invoices.'
      );
    }

    if (Number(taxPercentage) < 0 || Number(taxPercentage) > 100) {
      return sendError(res, 400, 'Tax percentage must be between 0 and 100');
    }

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
      tax: { percentage: taxPercentage, amount: roundCurrency((subTotal * taxPercentage) / 100) },
      totalAmount: roundCurrency(totalAmount),
      currency,
      dueDate,
      status: 'draft',
      paidAmount: 0,
      balanceAmount: roundCurrency(totalAmount),
      notes: notes || '',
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

    return sendSuccess(res, 201, 'Invoice created successfully', serializeInvoice(invoice));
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

    const pdfPath = await PDFService.generateInvoicePDF(invoice, student, company);

    const emailData = {
      invoiceNumber: invoice.invoiceNumber,
      studentName: student.fullName,
      totalAmount: invoice.totalAmount,
      currency: invoice.currency,
      dueDate: new Date(invoice.dueDate).toLocaleDateString(),
      companyName: company.name,
    };

    await EmailService.sendInvoice(student.email, emailData, pdfPath);

    invoice.status = 'sent';
    applyInvoiceLedger(invoice, { preserveNonPaymentStatus: true });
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
      .populate('createdByUser', 'name email')
      .sort({ createdAt: -1 });

    return sendSuccess(
      res,
      200,
      'Invoices retrieved successfully',
      invoices.map((invoice) => serializeInvoice(invoice))
    );
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch invoices', error.message);
  }
};

exports.recordInvoicePayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, paymentMethod, paidAt, reference, notes, installmentLabel } = req.body;
    const idempotencyKey = String(
      req.get('Idempotency-Key') || req.body.idempotencyKey || ''
    )
      .trim()
      .slice(0, 120);
    const invoice = await Invoice.findOne(await getScopedInvoiceFilter(req, { _id: id }));
    if (!invoice) return sendError(res, 404, 'Invoice not found');

    if (invoice.status === 'void') {
      return sendError(res, 400, 'Void invoices cannot receive payments');
    }

    // Reject a retry that uses the same Idempotency-Key — return the prior result so the
    // client can reconcile without double-recording the payment.
    if (idempotencyKey) {
      const replayed = (invoice.payments || []).find(
        (entry) => entry.idempotencyKey === idempotencyKey
      );
      if (replayed) {
        return sendSuccess(
          res,
          200,
          'Invoice payment already recorded for this idempotency key',
          serializeInvoice(invoice)
        );
      }
    }

    applyInvoiceLedger(invoice);
    const paymentAmount = roundCurrency(amount);

    if (!paymentAmount || paymentAmount <= 0) {
      return sendError(res, 400, 'Payment amount must be greater than zero');
    }

    const remainingBalance = roundCurrency(invoice.balanceAmount || 0);
    if (paymentAmount - remainingBalance > 0.009) {
      return sendError(
        res,
        400,
        'Payment amount cannot exceed the outstanding balance',
        `Remaining balance: ${remainingBalance}`
      );
    }

    const before = serializeInvoice(invoice);

    invoice.payments.push({
      amount: paymentAmount,
      paymentMethod: String(paymentMethod || '').trim(),
      paidAt: toPaymentDate(paidAt),
      reference: reference ? String(reference).trim().slice(0, 120) : '',
      notes: notes ? String(notes).trim().slice(0, 500) : '',
      installmentLabel: installmentLabel ? String(installmentLabel).trim().slice(0, 120) : '',
      recordedBy: req.user?._id,
      idempotencyKey: idempotencyKey || undefined,
    });

    applyInvoiceLedger(invoice);
    await invoice.save();
    await syncApplicantFeeStatus(invoice);

    const after = serializeInvoice(invoice);

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'update',
      resource: 'invoice',
      resourceId: invoice._id,
      resourceName: invoice.invoiceNumber,
      changes: {
        before: {
          status: before.status,
          paidAmount: before.paidAmount,
          balanceAmount: before.balanceAmount,
        },
        after: {
          status: after.status,
          paidAmount: after.paidAmount,
          balanceAmount: after.balanceAmount,
        },
      },
      metadata: {
        paymentAmount,
        paymentMethod: paymentMethod || 'manual',
      },
    });

    return sendSuccess(res, 201, 'Invoice payment recorded', after);
  } catch (error) {
    return sendError(res, 400, 'Failed to record invoice payment', error.message);
  }
};

exports.updateInvoiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, paymentMethod, amount, paidAt, reference, notes, installmentLabel } = req.body;
    const invoice = await Invoice.findOne(await getScopedInvoiceFilter(req, { _id: id }));
    if (!invoice) return sendError(res, 404, 'Invoice not found');

    applyInvoiceLedger(invoice);
    const nextStatus = String(status || '').trim().toLowerCase();
    const before = serializeInvoice(invoice);

    if (!nextStatus) {
      return sendError(res, 400, 'Invoice status is required');
    }

    if (nextStatus === 'paid') {
      const remainingBalance = roundCurrency(invoice.balanceAmount || 0);
      if (remainingBalance > 0) {
        invoice.payments.push({
          amount: amount ? roundCurrency(amount) : remainingBalance,
          paymentMethod: String(paymentMethod || invoice.paymentMethod || 'manual').trim(),
          paidAt: toPaymentDate(paidAt),
          reference: reference ? String(reference).trim().slice(0, 120) : '',
          notes:
            notes?.trim?.() ||
            'Invoice settled from accounting status update.',
          installmentLabel:
            installmentLabel?.trim?.() || 'Final settlement',
          recordedBy: req.user?._id,
        });
      }

      applyInvoiceLedger(invoice);
    } else if (['draft', 'sent', 'overdue'].includes(nextStatus)) {
      if (Number(invoice.paidAmount || 0) > 0) {
        return sendError(
          res,
          400,
          'Invoices with recorded payments must be managed through the payment ledger'
        );
      }

      invoice.status = nextStatus;
      if (paymentMethod) {
        invoice.paymentMethod = String(paymentMethod).trim();
      }
    } else if (nextStatus === 'partially-paid') {
      if (Number(invoice.paidAmount || 0) <= 0) {
        return sendError(res, 400, 'Record a payment before marking an invoice partially paid');
      }

      invoice.status = 'partially-paid';
    } else if (nextStatus === 'void') {
      if (Number(invoice.paidAmount || 0) > 0) {
        return sendError(res, 400, 'Invoices with recorded payments cannot be voided');
      }

      invoice.status = 'void';
      invoice.paidAt = null;
      invoice.lastPaymentAt = null;
      invoice.balanceAmount = roundCurrency(invoice.totalAmount || 0);
    } else {
      return sendError(res, 400, `Unsupported invoice status: ${status}`);
    }

    await invoice.save();

    // When an invoice is voided we must reverse any pending/approved commission tied to the
    // same applicant or student so agents are not paid for cancelled enrollments. Already-paid
    // commissions are left alone — those need a manual clawback decision.
    if (nextStatus === 'void') {
      const reversalScope = {
        companyId: invoice.companyId,
        status: { $in: ['pending', 'approved'] },
      };
      const commissionTargets = [];
      if (invoice.applicantId) {
        commissionTargets.push({ ...reversalScope, applicantId: invoice.applicantId });
      }
      if (invoice.studentId) {
        commissionTargets.push({ ...reversalScope, studentId: invoice.studentId });
      }
      if (commissionTargets.length) {
        await Commission.updateMany(
          { $or: commissionTargets },
          {
            $set: {
              status: 'cancelled',
              cancelledAt: new Date(),
              cancelReason: `Invoice ${invoice.invoiceNumber} voided`,
            },
          }
        );
      }
    }

    await syncApplicantFeeStatus(invoice);

    const after = serializeInvoice(invoice);

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'update',
      resource: 'invoice',
      resourceId: invoice._id,
      resourceName: invoice.invoiceNumber,
      changes: {
        before: {
          status: before.status,
          paidAmount: before.paidAmount,
          balanceAmount: before.balanceAmount,
        },
        after: {
          status: after.status,
          paidAmount: after.paidAmount,
          balanceAmount: after.balanceAmount,
        },
      },
    });

    return sendSuccess(res, 200, 'Invoice status updated', after);
  } catch (error) {
    return sendError(res, 400, 'Failed to update invoice status', error.message);
  }
};
