const Applicant = require('../models/Applicant');
const Invoice = require('../models/Invoice');
const Student = require('../models/Student');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const ApplicationLookupView = require('../models/ApplicationLookupView');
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
const LOOKUP_ALLOWED_SORT_FIELDS = new Set([
  'updatedAt',
  'createdAt',
  'deadline',
  'priority',
  'status',
  'country',
  'universityName',
]);

const normalizeStringArray = (value = []) =>
  Array.from(
    new Set(
      (Array.isArray(value) ? value : String(value || '').split(','))
        .map((item) => String(item || '').trim())
        .filter(Boolean)
    )
  );

const getScopedApplicationFilter = async (req, extra = {}) =>
  mergeFiltersWithAnd(
    { companyId: new mongoose.Types.ObjectId(req.companyId) },
    await buildScopedClause(req.user, 'applications', {
      branchField: 'branchId',
      assigneeFields: ['assignedOfficer', 'assignedCounsellor'],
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

const buildApplicationNumber = () => {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const suffix = String(Date.now()).slice(-6);
  return `APP-${y}${m}-${suffix}`;
};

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

const serializeCurrency = (value = {}) => ({
  amount: Number(value?.amount || 0) || 0,
  currency: String(value?.currency || 'USD').trim() || 'USD',
});

const serializeLookupRow = (application = {}) => {
  const documents = Array.isArray(application.documents) ? application.documents : [];
  const missingDocuments = documents
    .filter((item) => item.required !== false && ['pending', 'rejected'].includes(item.status))
    .map((item) => item.name)
    .filter(Boolean);
  const notes = Array.isArray(application.notes) ? application.notes : [];
  const latestRemark = application.remarks || notes[notes.length - 1]?.content || '';
  const timeline = Array.isArray(application.timeline) ? application.timeline : [];
  const latestTimeline = timeline[timeline.length - 1] || null;
  const student = application.studentId || {};

  return {
    _id: String(application._id || ''),
    applicantName: student.fullName || student.name || 'Unknown student',
    counsellor: application.assignedCounsellor
      ? {
        _id: String(application.assignedCounsellor._id || ''),
        name: application.assignedCounsellor.name || '',
        role: application.assignedCounsellor.primaryRoleKey || application.assignedCounsellor.role || '',
      }
      : null,
    mobileNumber: student.mobile || student.phone || '',
    email: student.email || '',
    applicationNumber: application.applicationNumber || '',
    applicationFee: serializeCurrency(application.applicationFee),
    previousDegree:
      student.educationHistory?.[student.educationHistory.length - 1]?.degree ||
      student.educationHistory?.[student.educationHistory.length - 1]?.level ||
      '',
    completionYear:
      student.educationHistory?.[student.educationHistory.length - 1]?.passingYear || '',
    gpa:
      student.educationHistory?.[student.educationHistory.length - 1]?.percentage ||
      student.educationHistory?.[student.educationHistory.length - 1]?.percentageValue ||
      '',
    intake: application.intake || {},
    admissionStatus: application.status || 'draft',
    studyProgram: application.courseName || '',
    university: application.universityName || '',
    tuitionFee: serializeCurrency(application.tuitionFee),
    serviceCharge: serializeCurrency(application.serviceCharge),
    visaFee: serializeCurrency(application.visaFee),
    paymentStatus: application.paymentStatus || 'pending',
    visaStatus: application.visaStatus || 'not_started',
    interviewStatus: application.interviewStatus || 'pending',
    remarks: latestRemark,
    assignedOfficer: application.assignedOfficer
      ? {
        _id: String(application.assignedOfficer._id || ''),
        name: application.assignedOfficer.name || '',
        email: application.assignedOfficer.email || '',
        role: application.assignedOfficer.primaryRoleKey || application.assignedOfficer.role || '',
      }
      : null,
    branch: application.branchId
      ? {
        _id: String(application.branchId._id || application.branchId),
        name: application.branchId.name || '',
        code: application.branchId.code || '',
      }
      : null,
    country: application.country || '',
    missingDocuments,
    missingDocumentsCount: missingDocuments.length,
    priority: application.priority || 'medium',
    deadline: application.deadline || null,
    tags: Array.isArray(application.tags) ? application.tags : [],
    status: application.status || 'draft',
    stage: application.stage || application.status || 'draft',
    latestTimeline,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
};

const normalizeLookupSort = (field = 'updatedAt', order = 'desc') => ({
  field: LOOKUP_ALLOWED_SORT_FIELDS.has(String(field || '').trim()) ? String(field).trim() : 'updatedAt',
  order: String(order || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc',
});

const applySearchFilter = (rows = [], search = '') => {
  const normalizedSearch = String(search || '').trim().toLowerCase();
  if (!normalizedSearch) {
    return rows;
  }

  return rows.filter((row) =>
    [
      row.applicantName,
      row.mobileNumber,
      row.email,
      row.applicationNumber,
      row.studyProgram,
      row.university,
      row.country,
      row.remarks,
      row.assignedOfficer?.name,
      row.counsellor?.name,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(normalizedSearch))
  );
};

const sortLookupRows = (rows = [], { field, order }) => {
  const direction = order === 'asc' ? 1 : -1;
  return rows.slice().sort((left, right) => {
    const leftValue = left[field];
    const rightValue = right[field];

    if (leftValue === rightValue) {
      return 0;
    }

    if (leftValue === null || typeof leftValue === 'undefined') {
      return 1;
    }
    if (rightValue === null || typeof rightValue === 'undefined') {
      return -1;
    }

    if (leftValue instanceof Date || rightValue instanceof Date) {
      return (new Date(leftValue).getTime() - new Date(rightValue).getTime()) * direction;
    }

    return String(leftValue).localeCompare(String(rightValue)) * direction;
  });
};

const buildLookupFilters = async (req, query = {}) => {
  const now = new Date();
  const filter = {
    ...(await getScopedApplicationFilter(req)),
  };

  if (query.status) {
    filter.status = String(query.status).trim();
  }
  if (query.country) {
    filter.country = String(query.country).trim();
  }
  if (query.branchId && mongoose.Types.ObjectId.isValid(query.branchId)) {
    filter.branchId = new mongoose.Types.ObjectId(query.branchId);
  }
  if (query.officerId && mongoose.Types.ObjectId.isValid(query.officerId)) {
    filter.assignedOfficer = new mongoose.Types.ObjectId(query.officerId);
  }
  if (query.counsellorId && mongoose.Types.ObjectId.isValid(query.counsellorId)) {
    filter.assignedCounsellor = new mongoose.Types.ObjectId(query.counsellorId);
  }
  if (query.paymentStatus) {
    filter.paymentStatus = String(query.paymentStatus).trim();
  }
  if (query.visaStatus) {
    filter.visaStatus = String(query.visaStatus).trim();
  }
  if (query.interviewStatus) {
    filter.interviewStatus = String(query.interviewStatus).trim();
  }
  if (query.priority) {
    filter.priority = String(query.priority).trim();
  }
  if (query.intakeMonth) {
    filter['intake.month'] = String(query.intakeMonth).trim();
  }
  if (query.intakeYear) {
    filter['intake.year'] = Number(query.intakeYear);
  }
  if (String(query.missingDocuments || '').toLowerCase() === 'true') {
    filter.documents = {
      $elemMatch: {
        required: { $ne: false },
        status: { $in: ['pending', 'rejected'] },
      },
    };
  }
  if (String(query.overdue || '').toLowerCase() === 'true') {
    filter.deadline = { $lt: now };
    filter.status = { $nin: ['completed', 'rejected', 'withdrawn'] };
  }
  if (String(query.urgent || '').toLowerCase() === 'true') {
    const urgentCutoff = new Date(now.getTime() + 72 * 60 * 60 * 1000);
    filter.$or = [{ priority: 'urgent' }, { deadline: { $lte: urgentCutoff } }];
  }

  return filter;
};

const fetchLookupRows = async (req, query = {}) => {
  const sort = normalizeLookupSort(query.sortBy, query.sortOrder);
  const filter = await buildLookupFilters(req, query);
  const [applications, workflowStages] = await Promise.all([
    Applicant.find(filter)
      .populate('studentId')
      .populate('branchId', 'name code isHeadOffice')
      .populate('assignedOfficer', 'name email role primaryRoleKey branchId')
      .populate('assignedCounsellor', 'name email role primaryRoleKey branchId')
      .sort({ [sort.field]: sort.order === 'asc' ? 1 : -1, updatedAt: -1 })
      .lean(),
    getTenantApplicationStages(req.companyId),
  ]);

  const rows = sortLookupRows(applications.map(serializeLookupRow), sort);

  return {
    rows: applySearchFilter(rows, query.search),
    applications,
    workflowStages,
    sort,
  };
};

const appendApplicationNote = (application, content, createdBy) => {
  const normalizedContent = String(content || '').trim();
  if (!normalizedContent) {
    return;
  }

  application.notes = Array.isArray(application.notes) ? application.notes : [];
  application.notes.push({
    content: normalizedContent,
    createdBy: createdBy || null,
    createdAt: new Date(),
  });
};

const validateTenantUser = async (companyId, userId) => {
  if (!userId) {
    return null;
  }

  const user = await User.findOne({
    _id: userId,
    companyId,
    isActive: true,
  })
    .select('name email role primaryRoleKey branchId')
    .lean();

  if (!user) {
    throw new Error('Selected user does not belong to this tenant.');
  }

  return user;
};

const updateLookupApplicationDocument = async (req, application, payload = {}) => {
  const updates = {};

  if (payload.assignedOfficer) {
    updates.assignedOfficer = (await validateTenantUser(req.companyId, payload.assignedOfficer))._id;
  }
  if (payload.assignedCounsellor) {
    updates.assignedCounsellor = (await validateTenantUser(req.companyId, payload.assignedCounsellor))._id;
  }
  if (payload.paymentStatus) {
    updates.paymentStatus = String(payload.paymentStatus).trim();
  }
  if (payload.visaStatus) {
    updates.visaStatus = String(payload.visaStatus).trim();
  }
  if (payload.interviewStatus) {
    updates.interviewStatus = String(payload.interviewStatus).trim();
  }
  if (payload.priority) {
    updates.priority = String(payload.priority).trim();
  }
  if (typeof payload.deadline !== 'undefined') {
    updates.deadline = payload.deadline ? new Date(payload.deadline) : null;
  }
  if (typeof payload.remarks !== 'undefined') {
    updates.remarks = String(payload.remarks || '').trim();
  }
  if (payload.tags) {
    updates.tags = normalizeStringArray(payload.tags);
  }
  if (payload.status) {
    const workflow = application.countryWorkflowId
      ? await getCountryWorkflow(req.companyId, application.country)
      : null;
    const workflowStages = workflow?.applicationStages?.length
      ? workflow.applicationStages
      : await getTenantApplicationStages(req.companyId);
    const normalizedStatus = String(payload.status).trim();
    const isWorkflowStage = workflowStages.some((stage) => stage.key === normalizedStatus);

    if (!isWorkflowStage && !isValidTransition('APPLICANT', application.status, normalizedStatus)) {
      throw new Error(`Invalid status transition from ${application.status} to ${normalizedStatus}`);
    }

    updates.status = normalizedStatus;
    updates.stage = normalizedStatus;
    application.timeline = Array.isArray(application.timeline) ? application.timeline : [];
    application.timeline.push({
      stage: normalizedStatus,
      label: getStageLabel(workflowStages, normalizedStatus),
      notes: String(payload.notes || payload.remarks || 'Lookup inline update').trim(),
      changedBy: req.user?._id || null,
      changedAt: new Date(),
    });
  }

  Object.assign(application, updates);
  appendApplicationNote(application, payload.notes || payload.remarks, req.user?._id);
  await application.save();

  await AuditLog.logAction({
    companyId: req.companyId,
    branchId: application.branchId || null,
    userId: req.user._id,
    userName: req.user.name,
    userRole: req.user.role,
    action: 'application_lookup_updated',
    actionType: 'update',
    module: 'applications',
    resource: 'application_lookup',
    resourceId: application._id,
    targetId: application._id,
    resourceName: application.applicationNumber || application.universityName,
    changes: { after: payload },
  });

  return application.populate([
    { path: 'studentId' },
    { path: 'branchId', select: 'name code isHeadOffice' },
    { path: 'assignedOfficer', select: 'name email role primaryRoleKey branchId' },
    { path: 'assignedCounsellor', select: 'name email role primaryRoleKey branchId' },
  ]);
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
      applicationNumber: buildApplicationNumber(),
      intake: { month: intakeMonth, year: intakeYear },
      status: initialStage,
      stage: initialStage,
      assignedOfficer: assignedOfficer || req.user?._id,
      assignedCounsellor: student.assignedCounselor || null,
      paymentStatus: req.body.paymentStatus || 'pending',
      visaStatus: req.body.visaStatus || 'not_started',
      interviewStatus: req.body.interviewStatus || 'pending',
      priority: req.body.priority || 'medium',
      deadline: req.body.deadline ? new Date(req.body.deadline) : null,
      serviceCharge: req.body.serviceCharge || {},
      visaFee: req.body.visaFee || {},
      tuitionFee: req.body.tuitionFee || {},
      remarks: String(req.body.remarks || '').trim(),
      tags: normalizeStringArray(req.body.tags),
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

    appendApplicationNote(application, req.body.notes || req.body.remarks, req.user?._id);
    await application.save();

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

exports.getApplicationsLookup = async (req, res) => {
  try {
    const pageValue = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limitValue = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const { rows, applications, workflowStages, sort } = await fetchLookupRows(req, req.query);
    const start = (pageValue - 1) * limitValue;
    const pagedRows = rows.slice(start, start + limitValue);

    return sendSuccess(res, 200, 'Applications lookup retrieved successfully', {
      rows: pagedRows,
      total: rows.length,
      currentPage: pageValue,
      totalPages: Math.ceil(rows.length / limitValue) || 1,
      sort,
      availableStatuses: Array.from(
        new Set([
          ...workflowStages.map((stage) => stage.key).filter(Boolean),
          ...applications.map((application) => application.status).filter(Boolean),
        ])
      ).sort(),
      availableCountries: Array.from(
        new Set(applications.map((application) => application.country).filter(Boolean))
      ).sort(),
      availablePriorities: ['low', 'medium', 'high', 'urgent'],
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch applications lookup', error.message);
  }
};

exports.patchLookupRow = async (req, res) => {
  try {
    const application = await Applicant.findOne(
      await getScopedApplicationFilter(req, { _id: req.params.id })
    );
    if (!application) {
      return sendError(res, 404, 'Application not found');
    }

    const updatedApplication = await updateLookupApplicationDocument(req, application, req.body);
    return sendSuccess(res, 200, 'Lookup row updated successfully', {
      row: serializeLookupRow(updatedApplication.toObject ? updatedApplication.toObject() : updatedApplication),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to update application lookup row', error.message);
  }
};

exports.bulkUpdateLookup = async (req, res) => {
  try {
    const applicationIds = normalizeStringArray(req.body.applicationIds);
    if (!applicationIds.length) {
      return sendError(res, 400, 'At least one application is required.');
    }

    const applications = await Applicant.find(
      await getScopedApplicationFilter(req, {
        _id: { $in: applicationIds.map((value) => new mongoose.Types.ObjectId(value)) },
      })
    );

    const updated = [];
    for (const application of applications) {
      const updatedApplication = await updateLookupApplicationDocument(req, application, req.body);
      updated.push(serializeLookupRow(updatedApplication.toObject ? updatedApplication.toObject() : updatedApplication));
    }

    return sendSuccess(res, 200, 'Application lookup bulk update completed', {
      updatedCount: updated.length,
      rows: updated,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to perform bulk update', error.message);
  }
};

exports.getLookupViews = async (req, res) => {
  try {
    const views = await ApplicationLookupView.find({
      companyId: req.companyId,
      $or: [{ ownerUserId: req.user._id }, { isShared: true }],
    })
      .sort({ updatedAt: -1, name: 1 })
      .lean();

    return sendSuccess(res, 200, 'Application lookup views retrieved successfully', {
      views,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch application lookup views', error.message);
  }
};

exports.saveLookupView = async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) {
      return sendError(res, 400, 'View name is required.');
    }

    const view = await ApplicationLookupView.findOneAndUpdate(
      {
        companyId: req.companyId,
        ownerUserId: req.user._id,
        name,
      },
      {
        $set: {
          branchId: req.body.branchId || null,
          filters: req.body.filters || {},
          sort: normalizeLookupSort(req.body.sort?.field, req.body.sort?.order),
          columns: Array.isArray(req.body.columns) ? req.body.columns : [],
          isShared: req.body.isShared === true,
          metadata: req.body.metadata || {},
        },
        $setOnInsert: {
          companyId: req.companyId,
          ownerUserId: req.user._id,
          name,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    );

    return sendSuccess(res, 200, 'Application lookup view saved successfully', { view });
  } catch (error) {
    return sendError(res, 400, 'Failed to save application lookup view', error.message);
  }
};

exports.exportLookup = async (req, res) => {
  try {
    const { rows } = await fetchLookupRows(req, req.query);
    const header = [
      'Applicant Name',
      'Application Number',
      'Country',
      'University',
      'Study Program',
      'Status',
      'Assigned Officer',
      'Counsellor',
      'Payment Status',
      'Visa Status',
      'Interview Status',
      'Priority',
      'Deadline',
      'Missing Documents',
      'Updated At',
    ];

    const csvRows = rows.map((row) => [
      row.applicantName,
      row.applicationNumber,
      row.country,
      row.university,
      row.studyProgram,
      row.status,
      row.assignedOfficer?.name || '',
      row.counsellor?.name || '',
      row.paymentStatus,
      row.visaStatus,
      row.interviewStatus,
      row.priority,
      row.deadline ? new Date(row.deadline).toISOString() : '',
      row.missingDocuments.join('; '),
      row.updatedAt ? new Date(row.updatedAt).toISOString() : '',
    ]);

    const csv = [header, ...csvRows]
      .map((record) =>
        record
          .map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=\"application-lookup.csv\"');
    return res.status(200).send(csv);
  } catch (error) {
    return sendError(res, 500, 'Failed to export application lookup', error.message);
  }
};

// ─── Document management ──────────────────────────────────────────────────────
// Two-phase upload using S3 presigned URLs:
//   1. POST /applicants/:id/documents/presign  → returns { uploadUrl, documentId }
//      Frontend uploads bytes directly to S3 with the signed URL (PUT).
//   2. POST /applicants/:id/documents/:documentId/finalize  → server verifies the
//      object exists, runs virus scan, marks status 'uploaded' or 'rejected'.
//
// The legacy POST /:id/documents (with `url` body) still works for backwards
// compatibility but skips the scan path.

const ALLOWED_DOCUMENT_STATUSES = new Set(['pending', 'uploaded', 'verified', 'rejected']);
const storage = require('../src/storage/s3Client');
const virusScan = require('../src/storage/virusScan');

exports.presignApplicationDocumentUpload = async (req, res) => {
  try {
    const filter = await getScopedApplicationFilter(req, { _id: req.params.id });
    const applicant = await Applicant.findOne(filter);
    if (!applicant) return sendError(res, 404, 'Application not found');

    if (!storage.isReady()) {
      return sendError(res, 503, 'File storage is not configured on this server');
    }

    const { name, contentType, contentLength, required } = req.body || {};
    if (!name || !String(name).trim()) {
      return sendError(res, 400, 'Document name is required');
    }

    // Reserve the document subdoc up-front so the frontend has an id to use in finalize.
    applicant.documents.push({
      name: String(name).trim().slice(0, 240),
      required: required !== false,
      status: 'pending',
      uploadedBy: req.user?._id,
    });
    const document = applicant.documents[applicant.documents.length - 1];

    let presigned;
    try {
      presigned = await storage.presignUpload({
        scope: 'applicants',
        ownerId: applicant._id,
        filename: document.name,
        contentType,
        contentLength,
        metadata: {
          companyId: String(req.companyId),
          applicantId: String(applicant._id),
          documentId: String(document._id),
        },
      });
    } catch (error) {
      // Roll back the reserved subdoc — don't pollute the schema with an unusable record.
      applicant.documents.pull(document._id);
      return sendError(res, error.statusCode || 400, error.message || 'Failed to presign upload');
    }

    document.notes = JSON.stringify({ s3Key: presigned.Key });
    await applicant.save();

    return sendSuccess(res, 201, 'Upload URL issued', {
      documentId: document._id,
      uploadUrl: presigned.uploadUrl,
      objectKey: presigned.Key,
      expiresIn: presigned.ttl,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to issue upload URL', error.message);
  }
};

exports.finalizeApplicationDocumentUpload = async (req, res) => {
  try {
    const filter = await getScopedApplicationFilter(req, { _id: req.params.id });
    const applicant = await Applicant.findOne(filter);
    if (!applicant) return sendError(res, 404, 'Application not found');

    const document = applicant.documents.id(req.params.documentId);
    if (!document) return sendError(res, 404, 'Document not found');

    if (!storage.isReady()) {
      return sendError(res, 503, 'File storage is not configured on this server');
    }

    let metadata = {};
    try {
      metadata = JSON.parse(document.notes || '{}');
    } catch {
      metadata = {};
    }
    const objectKey = metadata?.s3Key;
    if (!objectKey) {
      return sendError(res, 409, 'No upload was reserved for this document; call presign first');
    }

    const head = await storage.headObject(objectKey);
    if (!head) {
      return sendError(res, 409, 'Uploaded object not found yet — retry after the client upload finishes');
    }

    // Run virus scan synchronously for clean / infected; pending verdicts (e.g.
    // VirusTotal queue) are recorded so a follow-up job can resolve them.
    const scan = await virusScan.scanObject({ Key: objectKey });

    if (scan.status === 'infected') {
      // Quarantine: tag the object and DELETE locally so it cannot be downloaded.
      try { await storage.tagObject(objectKey, { 'scan-status': 'infected' }); } catch { /* noop */ }
      try { await storage.deleteObject(objectKey); } catch { /* noop */ }
      document.status = 'rejected';
      document.notes = JSON.stringify({ rejected: 'virus_detected', detail: scan.raw });
      await applicant.save();
      return sendError(res, 422, 'Uploaded file failed virus scan and was rejected');
    }

    document.status = 'uploaded';
    document.uploadedAt = new Date();
    document.uploadedBy = req.user?._id;
    document.url = objectKey; // store the canonical key; download endpoint generates signed URL
    document.notes = JSON.stringify({
      s3Key: objectKey,
      scan: { status: scan.status, raw: scan.raw, analysisId: scan.analysisId || null },
      contentType: head.contentType,
      contentLength: head.contentLength,
    });
    await applicant.save();

    return sendSuccess(res, 200, 'Document finalized', { document });
  } catch (error) {
    return sendError(res, 400, 'Failed to finalize document', error.message);
  }
};

exports.getApplicationDocumentDownloadUrl = async (req, res) => {
  try {
    const filter = await getScopedApplicationFilter(req, { _id: req.params.id });
    const applicant = await Applicant.findOne(filter).select('documents');
    if (!applicant) return sendError(res, 404, 'Application not found');

    const document = applicant.documents.id(req.params.documentId);
    if (!document || !document.url) {
      return sendError(res, 404, 'Document not found');
    }

    if (!storage.isReady()) {
      return sendError(res, 503, 'File storage is not configured on this server');
    }

    const downloadUrl = await storage.presignDownload(document.url, {
      downloadFilename: document.name,
    });
    return sendSuccess(res, 200, 'Download URL issued', { downloadUrl });
  } catch (error) {
    return sendError(res, 400, 'Failed to issue download URL', error.message);
  }
};

exports.addApplicationDocument = async (req, res) => {
  try {
    const filter = await getScopedApplicationFilter(req, { _id: req.params.id });
    const applicant = await Applicant.findOne(filter);
    if (!applicant) return sendError(res, 404, 'Application not found');

    const { name, url, notes, required, status } = req.body || {};
    if (!name || !String(name).trim()) {
      return sendError(res, 400, 'Document name is required');
    }
    if (url && !/^https?:\/\//i.test(String(url).trim())) {
      return sendError(res, 400, 'Document url must be an absolute http(s) URL');
    }
    const safeStatus = ALLOWED_DOCUMENT_STATUSES.has(String(status || '').toLowerCase())
      ? String(status).toLowerCase()
      : url ? 'uploaded' : 'pending';

    applicant.documents.push({
      name: String(name).trim().slice(0, 240),
      required: required !== false,
      status: safeStatus,
      notes: notes ? String(notes).trim().slice(0, 1000) : '',
      url: url ? String(url).trim().slice(0, 2048) : undefined,
      uploadedAt: url ? new Date() : undefined,
      uploadedBy: url ? req.user?._id : undefined,
    });
    await applicant.save();

    const document = applicant.documents[applicant.documents.length - 1];
    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user?._id,
      userName: req.user?.name,
      userRole: req.user?.role,
      action: 'application_document_added',
      resource: 'application',
      resourceId: applicant._id,
      resourceName: applicant.applicationNumber,
      metadata: { documentId: document?._id, name: document?.name },
    }).catch(() => null);

    return sendSuccess(res, 201, 'Document added', { document });
  } catch (error) {
    return sendError(res, 400, 'Failed to add document', error.message);
  }
};

exports.updateApplicationDocument = async (req, res) => {
  try {
    const filter = await getScopedApplicationFilter(req, { _id: req.params.id });
    const applicant = await Applicant.findOne(filter);
    if (!applicant) return sendError(res, 404, 'Application not found');

    const document = applicant.documents.id(req.params.documentId);
    if (!document) return sendError(res, 404, 'Document not found');

    const { name, url, notes, status, required } = req.body || {};
    if (url !== undefined && url && !/^https?:\/\//i.test(String(url).trim())) {
      return sendError(res, 400, 'Document url must be an absolute http(s) URL');
    }
    if (status !== undefined) {
      const next = String(status).toLowerCase();
      if (!ALLOWED_DOCUMENT_STATUSES.has(next)) {
        return sendError(res, 400, `Invalid status: ${status}`);
      }
      document.status = next;
    }
    if (name !== undefined) document.name = String(name).trim().slice(0, 240);
    if (notes !== undefined) document.notes = String(notes).trim().slice(0, 1000);
    if (required !== undefined) document.required = required !== false;
    if (url !== undefined) {
      document.url = url ? String(url).trim().slice(0, 2048) : undefined;
      if (url) {
        document.uploadedAt = new Date();
        document.uploadedBy = req.user?._id;
        if (document.status === 'pending') {
          document.status = 'uploaded';
        }
      }
    }

    await applicant.save();
    return sendSuccess(res, 200, 'Document updated', { document });
  } catch (error) {
    return sendError(res, 400, 'Failed to update document', error.message);
  }
};

exports.removeApplicationDocument = async (req, res) => {
  try {
    const filter = await getScopedApplicationFilter(req, { _id: req.params.id });
    const applicant = await Applicant.findOne(filter);
    if (!applicant) return sendError(res, 404, 'Application not found');

    const document = applicant.documents.id(req.params.documentId);
    if (!document) return sendError(res, 404, 'Document not found');

    document.deleteOne();
    await applicant.save();
    return sendSuccess(res, 200, 'Document removed');
  } catch (error) {
    return sendError(res, 400, 'Failed to remove document', error.message);
  }
};
