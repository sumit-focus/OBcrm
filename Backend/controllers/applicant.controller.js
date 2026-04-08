const Applicant = require('../models/Applicant');
const Invoice = require('../models/Invoice');
const Student = require('../models/Student');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { isValidTransition } = require('../constants/workflow');
const { normalizeRoleKey } = require('../constants/rbac');
const mongoose = require('mongoose');
const { buildScopedClause, mergeFiltersWithAnd } = require('../services/accessControl.service');
const { createNotification } = require('../services/notification.service');
const {
  getCountryWorkflow,
  getTenantApplicationStages,
} = require('../services/countryWorkflow.service');

const APPLICATION_TEAM_ROLE_KEYS = ['application_officer', 'head_office_admin', 'branch_manager'];
const ACCOUNT_TEAM_ROLE_KEYS = ['accountant', 'head_office_admin'];

const getScopedApplicationFilter = async (req, extra = {}) =>
  mergeFiltersWithAnd(
    { companyId: new mongoose.Types.ObjectId(req.companyId) },
    await buildScopedClause(req.user, 'applications', {
      branchField: 'branchId',
      assigneeFields: ['assignedOfficer'],
      creatorFields: ['createdByUser'],
      ownerFields: ['assignedOfficer'],
    }),
    extra
  );

const getStageLabel = (stages = [], stageKey = '') =>
  stages.find((stage) => stage.key === stageKey)?.label ||
  String(stageKey || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const statusRequiresAccountClearance = (status) => {
  const normalizedStatus = String(status || '').trim().toLowerCase();
  if (!normalizedStatus) {
    return false;
  }

  const safePrefixes = [
    'draft',
    'assessment',
    'review',
    'document',
    'pending',
    'initial',
    'intake',
  ];

  return !safePrefixes.some((prefix) => normalizedStatus.includes(prefix));
};

const buildAccountClearanceSnapshot = async (application) => {
  const invoiceFilter = {
    companyId: application.companyId,
    $or: [{ applicantId: application._id }],
  };

  if (application.studentId) {
    invoiceFilter.$or.push({ studentId: application.studentId });
  }

  const invoices = await Invoice.find(invoiceFilter)
    .select('status totalAmount applicantId studentId')
    .lean();

  const scopedInvoices = invoices.filter((invoice) =>
    invoice.applicantId
      ? String(invoice.applicantId) === String(application._id)
      : String(invoice.studentId) === String(application.studentId)
  );

  const relevantInvoices = scopedInvoices.filter((invoice) => invoice.status !== 'void');
  const hasPaidInvoice = relevantInvoices.some((invoice) => invoice.status === 'paid');
  const hasPendingInvoice = relevantInvoices.some((invoice) =>
    ['draft', 'sent', 'partially-paid', 'overdue'].includes(invoice.status)
  );

  const feeStatus = String(application.applicationFee?.status || 'pending').toLowerCase();
  const isCleared = feeStatus === 'paid' || hasPaidInvoice;

  return {
    isCleared,
    source:
      feeStatus === 'paid'
        ? 'application_fee'
        : hasPaidInvoice
          ? 'invoice'
          : relevantInvoices.length
            ? 'invoice_pending'
            : 'application_fee',
    applicationFeeStatus: feeStatus,
    invoiceCount: relevantInvoices.length,
    hasPendingInvoice,
  };
};

const serializeApplication = async (application) => {
  const plainApplication = application?.toObject ? application.toObject() : application;
  return {
    ...plainApplication,
    accountClearance: await buildAccountClearanceSnapshot(plainApplication),
  };
};

const resolveRoleRecipients = async ({ companyId, branchId, roleKeys = [] }) => {
  const normalizedRoleKeys = roleKeys.map((roleKey) => normalizeRoleKey(roleKey));
  const branchMatch = mongoose.Types.ObjectId.isValid(String(branchId || ''))
    ? new mongoose.Types.ObjectId(branchId)
    : null;

  const query = {
    companyId,
    isActive: true,
    $or: [{ primaryRoleKey: { $in: normalizedRoleKeys } }, { role: { $in: normalizedRoleKeys } }],
  };

  if (branchMatch) {
    query.$and = [
      {
        $or: [
          { branchId: branchMatch },
          { accessibleBranchIds: branchMatch },
          { isHeadOffice: true },
        ],
      },
    ];
  }

  const users = await User.find(query).select('_id');
  return users.map((user) => String(user._id));
};

const notifyApplicationStakeholders = async ({
  application,
  student,
  title,
  message,
  metadata = {},
  includeAccountTeam = true,
}) => {
  const roleRecipients = await Promise.all([
    resolveRoleRecipients({
      companyId: application.companyId,
      branchId: application.branchId,
      roleKeys: APPLICATION_TEAM_ROLE_KEYS,
    }),
    includeAccountTeam
      ? resolveRoleRecipients({
        companyId: application.companyId,
        branchId: application.branchId,
        roleKeys: ACCOUNT_TEAM_ROLE_KEYS,
      })
      : Promise.resolve([]),
  ]);

  const recipients = new Set([
    ...(application.assignedOfficer ? [String(application.assignedOfficer)] : []),
    ...roleRecipients.flat(),
  ]);

  await Promise.all(
    Array.from(recipients).map((userId) =>
      createNotification({
        companyId: application.companyId,
        branchId: application.branchId,
        userId,
        type: 'crm',
        title,
        message,
        entityType: 'application',
        entityId: application._id,
        link: '/tenant/applications',
        metadata: {
          studentId: application.studentId,
          studentName: student?.fullName || '',
          applicationStatus: application.status,
          ...metadata,
        },
      })
    )
  );
};

exports.createApplication = async (req, res) => {
  try {
    const {
      studentId,
      universityName,
      country,
      courseName,
      intakeMonth,
      intakeYear,
      assignedOfficer,
    } = req.body;

    const student = await Student.findOne({ _id: studentId, companyId: req.companyId });
    if (!student) return sendError(res, 404, 'Student not found');

    const workflow = await getCountryWorkflow(req.companyId, country);
    const workflowStages = workflow?.applicationStages?.length
      ? workflow.applicationStages
      : await getTenantApplicationStages(req.companyId);
    const initialStage = workflowStages[0]?.key || 'draft';

    const application = await Applicant.create({
      companyId: req.companyId,
      branchId: student.branchId,
      createdByUser: req.user?._id,
      studentId,
      universityName,
      country,
      countryWorkflowId: workflow?._id || null,
      courseName,
      intake: { month: intakeMonth, year: intakeYear },
      status: initialStage,
      stage: initialStage,
      assignedOfficer: assignedOfficer || req.user?._id,
      timeline: [
        {
          stage: initialStage,
          label: getStageLabel(workflowStages, initialStage),
          notes: 'Application created',
          changedBy: req.user?._id,
          changedAt: new Date(),
        },
      ],
      documents: (workflow?.documentChecklist || []).map((item) => ({
        name: item.name,
        required: item.required !== false,
        status: 'pending',
        notes: item.description || '',
      })),
    });

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'create',
      resource: 'application',
      resourceId: application._id,
      resourceName: `${student.fullName} at ${universityName}`,
    });

    await notifyApplicationStakeholders({
      application,
      student,
      title: 'New application ready for processing',
      message: `${student.fullName} moved into the application stage for ${universityName}.`,
      metadata: {
        event: 'application_created',
      },
    });

    return sendSuccess(
      res,
      201,
      'Application created successfully',
      await serializeApplication(application)
    );
  } catch (error) {
    return sendError(res, 400, 'Failed to create application', error.message);
  }
};

exports.updateApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const application = await Applicant.findOne(await getScopedApplicationFilter(req, { _id: id }));
    if (!application) return sendError(res, 404, 'Application not found');

    const workflow = application.countryWorkflowId
      ? await getCountryWorkflow(req.companyId, application.country)
      : null;
    const workflowStages = workflow?.applicationStages?.length
      ? workflow.applicationStages
      : await getTenantApplicationStages(req.companyId);
    const isWorkflowStage = workflowStages.some((stage) => stage.key === status);

    if (!isWorkflowStage && !isValidTransition('APPLICANT', application.status, status)) {
      return sendError(
        res,
        400,
        `Invalid status transition from ${application.status} to ${status}`
      );
    }

    const oldStatus = application.status;

    if (statusRequiresAccountClearance(status)) {
      const accountClearance = await buildAccountClearanceSnapshot(application);
      if (!accountClearance.isCleared) {
        return sendError(
          res,
          400,
          'Account clearance is required before progressing this application stage',
          `Current account status: ${accountClearance.applicationFeeStatus}`
        );
      }
    }

    application.status = status;
    application.stage = status;
    application.timeline = application.timeline || [];
    application.timeline.push({
      stage: status,
      label: getStageLabel(workflowStages, status),
      notes: req.body.notes || '',
      changedBy: req.user?._id,
      changedAt: new Date(),
    });
    await application.save();

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'update',
      resource: 'application',
      resourceId: application._id,
      resourceName: application.universityName,
      changes: { before: { status: oldStatus }, after: { status } },
    });

    const student = await Student.findOne({
      _id: application.studentId,
      companyId: req.companyId,
    })
      .select('fullName')
      .lean();

    await notifyApplicationStakeholders({
      application,
      student,
      title: 'Application stage updated',
      message: `${student?.fullName || 'Student'} application moved to ${getStageLabel(workflowStages, status)}.`,
      metadata: {
        event: 'application_status_changed',
        previousStatus: oldStatus,
        nextStatus: status,
      },
      includeAccountTeam: statusRequiresAccountClearance(status),
    });

    return sendSuccess(
      res,
      200,
      'Application status updated',
      await serializeApplication(application)
    );
  } catch (error) {
    return sendError(res, 400, 'Failed to update application status', error.message);
  }
};

exports.setFinalChoice = async (req, res) => {
  try {
    const { id } = req.params;
    const shouldBeFinalChoice = req.body?.isFinalChoice !== false;

    const application = await Applicant.findOne(await getScopedApplicationFilter(req, { _id: id }));
    if (!application) return sendError(res, 404, 'Application not found');

    if (shouldBeFinalChoice) {
      await Applicant.updateMany(
        {
          companyId: application.companyId,
          studentId: application.studentId,
          _id: { $ne: application._id },
        },
        {
          $set: {
            isFinalChoice: false,
            finalChoiceSelectedAt: null,
            finalChoiceSelectedBy: null,
          },
        }
      );

      application.isFinalChoice = true;
      application.finalChoiceSelectedAt = new Date();
      application.finalChoiceSelectedBy = req.user?._id;
    } else {
      application.isFinalChoice = false;
      application.finalChoiceSelectedAt = null;
      application.finalChoiceSelectedBy = null;
    }

    await application.save();

    const student = await Student.findOne({
      _id: application.studentId,
      companyId: req.companyId,
    })
      .select('fullName')
      .lean();

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'update',
      resource: 'application',
      resourceId: application._id,
      resourceName: application.universityName,
      metadata: {
        action: shouldBeFinalChoice ? 'set_final_choice' : 'clear_final_choice',
      },
    });

    await notifyApplicationStakeholders({
      application,
      student,
      title: shouldBeFinalChoice
        ? 'Final course selected'
        : 'Final course selection cleared',
      message: shouldBeFinalChoice
        ? `${student?.fullName || 'Student'} final course is now ${application.courseName} at ${application.universityName}.`
        : `${student?.fullName || 'Student'} final course selection has been cleared.`,
      metadata: {
        event: shouldBeFinalChoice ? 'application_final_choice_set' : 'application_final_choice_cleared',
      },
      includeAccountTeam: false,
    });

    return sendSuccess(
      res,
      200,
      shouldBeFinalChoice ? 'Final course selected' : 'Final course selection cleared',
      await serializeApplication(application)
    );
  } catch (error) {
    return sendError(res, 400, 'Failed to update final course selection', error.message);
  }
};

exports.getApplications = async (req, res) => {
  try {
    const applications = await Applicant.find(
      await getScopedApplicationFilter(
        req,
        req.query.branchId && mongoose.Types.ObjectId.isValid(req.query.branchId)
          ? { branchId: new mongoose.Types.ObjectId(req.query.branchId) }
          : {}
      )
    )
      .populate('studentId')
      .populate('countryWorkflowId')
      .populate('assignedOfficer', 'name email role')
      .populate('finalChoiceSelectedBy', 'name email role')
      .sort({ createdAt: -1 });
    const serializedApplications = await Promise.all(
      applications.map((application) => serializeApplication(application))
    );
    return sendSuccess(
      res,
      200,
      'Applications retrieved successfully',
      serializedApplications
    );
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch applications', error.message);
  }
};
