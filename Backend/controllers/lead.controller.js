const mongoose = require('mongoose');
const Lead = require('../models/Lead');
const LeadAssignment = require('../models/LeadAssignment');
const Student = require('../models/Student');
const User = require('../models/User');
const Branch = require('../models/Branch');
const CountryWorkflow = require('../models/CountryWorkflow');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { calculateLeadScore } = require('../utils/leadScoring');
const { runReminderSweep } = require('../services/followUpReminder.service');
const {
  buildLeadQueueClause,
  getOperationalQueues,
} = require('../services/leadQueue.service');
const {
  buildScopedClause,
  mergeFiltersWithAnd,
} = require('../services/accessControl.service');
const {
  getTenantApplicationStages,
  getTenantLeadStages,
} = require('../services/countryWorkflow.service');
const {
  ensureDefaultFunnelSetup,
  moveLeadToStage,
} = require('../services/funnel.service');

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const FOLLOW_UP_PENDING_STATUSES = ['pending', 'overdue'];

const LEAD_WRITE_FIELDS = [
  'serviceType',
  'entityType',
  'firstName',
  'lastName',
  'name',
  'email',
  'phone',
  'mobile',
  'whatsappNumber',
  'fullAddress',
  'dob',
  'gender',
  'guardianName',
  'guardianContact',
  'maritalStatus',
  'appliedCountryBefore',
  'howDidYouKnowUs',
  'source',
  'sourceType',
  'sourceMeta',
  'campaign',
  'branchName',
  'stream',
  'interestedFor',
  'courseLevel',
  'preferredLocation',
  'interestedCourse',
  'preferredCountries',
  'preferredStudyLevel',
  'preferredIntake',
  'budget',
  'preparationClass',
  'overallScore',
  'workExperience',
  'qualifications',
  'education',
  'englishTest',
  'stage',
  'status',
  'pipelineStage',
  'recordType',
  'tags',
  'interestedCountry',
  'metadata',
  'priority',
  'branchId',
  'assignedCounsellor',
  'assignedTo',
  'primaryAssigneeId',
  'notes',
];

const toObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(value) ? new mongoose.Types.ObjectId(value) : null;

const buildObjectIdFilter = (field, value) => {
  const objectId = toObjectId(value);
  return objectId ? { [field]: objectId } : {};
};

const toPositiveInt = (value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
};

const escapeRegExp = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeKey = (value = '') =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

const splitFullName = (value = '') => {
  const parts = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return {
    firstName: parts.shift() || '',
    lastName: parts.join(' '),
  };
};

const formatLeadName = (lead) =>
  lead?.fullName ||
  lead?.name ||
  `${lead?.firstName || ''} ${lead?.lastName || ''}`.trim() ||
  'Unnamed lead';

const appendLeadActivity = (lead, type, description, metadata = {}) => {
  lead.activities = Array.isArray(lead.activities) ? lead.activities : [];
  lead.activities.push({
    type,
    description,
    performedBy: lead._currentActorId || null,
    metadata,
  });
};

const scoreLead = (lead) => {
  const scoring = calculateLeadScore(lead);
  lead.leadScore = scoring.score;
  lead.leadCategory = scoring.category;
  return scoring;
};

const pickLeadPayload = (payload = {}, { allowNotes = false } = {}) =>
  LEAD_WRITE_FIELDS.reduce((accumulator, field) => {
    if (field === 'notes' && !allowNotes) {
      return accumulator;
    }

    if (typeof payload[field] !== 'undefined') {
      accumulator[field] = payload[field];
    }

    return accumulator;
  }, {});

const getScopedLeadFilter = async (req, extra = {}, moduleKey = 'leads') => {
  const companyId = toObjectId(req.companyId);
  const scopedClause = await buildScopedClause(req.user, moduleKey, {
    branchField: 'branchId',
    assigneeFields: ['assignedCounsellor', 'assignedTo', 'primaryAssigneeId'],
    creatorFields: ['createdByUser'],
    ownerFields: ['ownerUserId'],
  });

  return mergeFiltersWithAnd(
    { companyId, deletedAt: null },
    scopedClause,
    extra
  );
};

const buildSearchClause = (search = '') => {
  const normalized = String(search || '').trim();
  if (!normalized) {
    return {};
  }

  const regex = new RegExp(escapeRegExp(normalized), 'i');
  return {
    $or: [
      { firstName: regex },
      { lastName: regex },
      { name: regex },
      { email: regex },
      { phone: regex },
      { mobile: regex },
      { branchName: regex },
      { interestedFor: regex },
      { stream: regex },
    ],
  };
};

const normalizeLeadStatus = async (companyId, value, fallback = 'new') => {
  const allowedStatuses = (await getTenantLeadStages(companyId)).map((stage) => stage.key);
  const normalized = normalizeKey(value || fallback);
  return allowedStatuses.includes(normalized) ? normalized : fallback;
};

const toBooleanQuery = (value) =>
  ['1', 'true', 'yes', 'on'].includes(String(value || '').trim().toLowerCase());

const buildNextFollowUpClause = (filter) => ({
  $or: [{ nextFollowUpAt: filter }, { nextFollowUp: filter }, { nextFollowupAt: filter }],
});

const buildOperationalLeadFilters = async (req, { ignoreQueue = false } = {}) => {
  const filterParts = [buildSearchClause(req.query.search)];

  if (!ignoreQueue && req.query.queue) {
    filterParts.push(buildLeadQueueClause(req.query.queue));
  }

  const requestedStage = req.query.stage || req.query.status;
  if (requestedStage) {
    const normalizedStage = await normalizeLeadStatus(req.companyId, requestedStage, 'new');
    filterParts.push({
      $or: [{ stage: normalizedStage }, { status: normalizedStage }, { pipelineStage: normalizedStage }],
    });
  }

  if (req.query.branchId && mongoose.Types.ObjectId.isValid(req.query.branchId)) {
    filterParts.push({ branchId: new mongoose.Types.ObjectId(req.query.branchId) });
  }

  if (req.query.priority) {
    filterParts.push({ priority: String(req.query.priority).trim().toLowerCase() });
  }

  if (req.query.assigneeScope === 'my' || toBooleanQuery(req.query.assignedToMe)) {
    filterParts.push({
      $or: [
        { assignedTo: req.user?._id || null },
        { assignedCounsellor: req.user?._id || null },
        { primaryAssigneeId: req.user?._id || null },
      ],
    });
  }

  if (toBooleanQuery(req.query.hotOnly) || toBooleanQuery(req.query.hot)) {
    filterParts.push({ isHot: true });
  }

  if (toBooleanQuery(req.query.dueToday) || toBooleanQuery(req.query.dueTodayOnly)) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    filterParts.push(buildNextFollowUpClause({ $gte: start, $lte: end }));
  }

  if (toBooleanQuery(req.query.overdue) || toBooleanQuery(req.query.overdueOnly)) {
    filterParts.push(buildNextFollowUpClause({ $lt: new Date() }));
  }

  return mergeFiltersWithAnd(...filterParts);
};

const buildLeadQueueSummary = async (req) => {
  const baseExtraFilters = await buildOperationalLeadFilters(req, { ignoreQueue: true });
  const queueDefinitions = getOperationalQueues();

  const counts = await Promise.all(
    queueDefinitions.map(async (queue) => ({
      ...queue,
      count: await Lead.countDocuments(
        await getScopedLeadFilter(req, mergeFiltersWithAnd(baseExtraFilters, buildLeadQueueClause(queue.key)))
      ),
    }))
  );

  return counts;
};

const ensureBranchContext = async ({ companyId, branchId, branchName }) => {
  if (!branchId && !branchName) {
    return { branchId: null, branchName: '' };
  }

  const query = {
    companyId,
    deletedAt: null,
    isActive: true,
  };

  if (branchId && mongoose.Types.ObjectId.isValid(branchId)) {
    query._id = branchId;
  } else if (branchName) {
    query.name = String(branchName).trim();
  }

  const branch = await Branch.findOne(query).select('_id name').lean();
  return {
    branchId: branch?._id || (branchId && mongoose.Types.ObjectId.isValid(branchId) ? branchId : null),
    branchName: branch?.name || String(branchName || '').trim(),
  };
};

const ensureAssignee = async ({ companyId, assigneeId }) => {
  if (!assigneeId || !mongoose.Types.ObjectId.isValid(assigneeId)) {
    return null;
  }

  return User.findOne({
    _id: assigneeId,
    companyId,
    isActive: true,
  })
    .select('_id name email role primaryRoleKey branchId')
    .lean();
};

const findDuplicateLead = async ({ companyId, phone, mobile, email, excludeId = null }) => {
  const normalizedPhone = String(phone || mobile || '').trim();
  const normalizedEmail = String(email || '')
    .trim()
    .toLowerCase();

  if (!normalizedPhone && !normalizedEmail) {
    return null;
  }

  const query = {
    companyId,
    deletedAt: null,
    $or: [],
  };

  if (normalizedPhone) {
    query.$or.push({ phone: normalizedPhone }, { mobile: normalizedPhone });
  }

  if (normalizedEmail) {
    query.$or.push({ email: normalizedEmail });
  }

  if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
    query._id = { $ne: excludeId };
  }

  return query.$or.length
    ? Lead.findOne(query)
      .select('_id name firstName lastName phone mobile email status branchName assignedCounsellor')
      .lean()
    : null;
};

const getAssignmentsForLead = async (companyId, lead) => {
  const assignments = await LeadAssignment.find({
    companyId,
    leadId: lead._id,
    active: true,
  })
    .populate('userId', 'name email role primaryRoleKey')
    .sort({ isPrimary: -1, assignedAt: 1 })
    .lean();

  if (assignments.length) {
    return assignments.map((assignment) => ({
      _id: assignment._id,
      assignmentId: assignment._id,
      userId: assignment.userId?._id || assignment.userId,
      userName: assignment.userId?.name || '',
      email: assignment.userId?.email || '',
      role: assignment.userId?.primaryRoleKey || assignment.userId?.role || '',
      isPrimary: Boolean(assignment.isPrimary),
      assignmentType: assignment.assignmentType || 'primary',
      assignedAt: assignment.assignedAt,
      note: assignment.note || '',
    }));
  }

  if (!lead.assignedCounsellor) {
    return [];
  }

  const assigneeId = String(lead.assignedCounsellor?._id || lead.assignedCounsellor);
  return [
    {
      _id: assigneeId,
      assignmentId: assigneeId,
      userId: assigneeId,
      userName: lead.assignedCounsellor?.name || '',
      email: lead.assignedCounsellor?.email || '',
      role:
        lead.assignedCounsellor?.primaryRoleKey ||
        lead.assignedCounsellor?.role ||
        '',
      isPrimary: true,
      assignmentType: 'primary',
      assignedAt: lead.updatedAt || lead.createdAt,
      note: '',
    },
  ];
};

const savePrimaryAssignment = async ({ companyId, lead, assignee, actorId, note = '' }) => {
  await LeadAssignment.updateMany(
    { companyId, leadId: lead._id, active: true },
    {
      $set: {
        active: false,
        isPrimary: false,
        unassignedAt: new Date(),
        unassignedBy: actorId || null,
      },
    }
  );

  if (!assignee?._id) {
    lead.assignedCounsellor = null;
    lead.assignedTo = null;
    lead.primaryAssigneeId = null;
    lead.assigneeIds = [];
    return [];
  }

  await LeadAssignment.create({
    companyId,
    leadId: lead._id,
    userId: assignee._id,
    branchId: lead.branchId || null,
    assignmentType: 'primary',
    isPrimary: true,
    assignedBy: actorId || null,
    note: String(note || '').trim(),
  });

  lead.assignedCounsellor = assignee._id;
  lead.assignedTo = assignee._id;
  lead.primaryAssigneeId = assignee._id;
  lead.assigneeIds = [assignee._id];
  if (!lead.ownerUserId) {
    lead.ownerUserId = assignee._id;
  }

  return getAssignmentsForLead(companyId, lead);
};

const refreshLeadFollowUpStatuses = (lead, now = new Date()) => {
  let changed = false;

  (lead.followUps || []).forEach((followUp) => {
    if (
      followUp.status === 'pending' &&
      followUp.scheduledAt &&
      new Date(followUp.scheduledAt).getTime() < now.getTime()
    ) {
      followUp.status = 'overdue';
      followUp.reminderMeta = {
        ...(followUp.reminderMeta || {}),
        isOverdue: true,
      };
      changed = true;
    }
  });

  return changed;
};

const toFollowUpRow = (lead, followUp, now = new Date()) => {
  const scheduledAt = followUp?.scheduledAt ? new Date(followUp.scheduledAt) : null;
  const completed = followUp?.status === 'completed';
  const overdue =
    !completed &&
    scheduledAt &&
    scheduledAt.getTime() < now.getTime() &&
    FOLLOW_UP_PENDING_STATUSES.includes(followUp.status);
  const dueToday =
    !completed &&
    scheduledAt &&
    scheduledAt.toDateString() === now.toDateString();

  return {
    _id: String(followUp._id),
    leadId: String(lead._id),
    leadName: formatLeadName(lead),
    email: lead.email || '',
    phone: lead.phone || '',
    mobile: lead.mobile || '',
    branchName: lead.branchName || lead.branchId?.name || '',
    assignedCounsellor: lead.assignedCounsellor
      ? {
        _id: lead.assignedCounsellor._id || lead.assignedCounsellor,
        name: lead.assignedCounsellor.name || '',
        email: lead.assignedCounsellor.email || '',
      }
      : null,
    scheduledAt: followUp.scheduledAt,
    status: overdue ? 'overdue' : followUp.status,
    urgency: completed ? 'completed' : overdue ? 'overdue' : dueToday ? 'due_today' : 'upcoming',
    outcomeType: followUp.outcomeType || '',
    completionNotes: followUp.completionNotes || '',
    nextFollowUpDate: followUp.nextFollowUpDate || null,
    reminderMeta: followUp.reminderMeta || {},
    followUp,
  };
};

const loadVisibleFollowUpRows = async ({
  req,
  moduleKey = 'followups',
  onlyPending = false,
  extraFilters = {},
}) => {
  const followUpFilters = onlyPending
    ? {
      followUps: {
        $elemMatch: {
          status: { $in: FOLLOW_UP_PENDING_STATUSES },
        },
      },
    }
    : { followUps: { $exists: true, $ne: [] } };

  const filter = await getScopedLeadFilter(
    req,
    mergeFiltersWithAnd(extraFilters, followUpFilters),
    moduleKey
  );

  const leads = await Lead.find(filter)
    .populate('assignedCounsellor', 'name email role primaryRoleKey')
    .populate('branchId', 'name')
    .sort({ nextFollowUp: 1, createdAt: -1 });

  const now = new Date();
  const rows = [];

  for (const lead of leads) {
    if (refreshLeadFollowUpStatuses(lead, now)) {
      await lead.save();
    }

    (lead.followUps || [])
      .filter((followUp) => !onlyPending || FOLLOW_UP_PENDING_STATUSES.includes(followUp.status))
      .forEach((followUp) => {
        rows.push(toFollowUpRow(lead, followUp, now));
      });
  }

  return rows.sort(
    (left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime()
  );
};

const buildFollowUpSummary = (rows = []) => {
  const now = new Date();
  const overdueFollowUps = rows.filter((row) => row.status === 'overdue');
  const todayFollowUps = rows.filter((row) => row.urgency === 'due_today');
  const pendingRows = rows.filter((row) => row.status === 'pending');
  const completedRows = rows.filter((row) => row.status === 'completed');

  const leadMap = new Map();
  rows.forEach((row) => {
    if (!leadMap.has(row.leadId)) {
      leadMap.set(row.leadId, {
        _id: row.leadId,
        leadId: row.leadId,
        leadName: row.leadName,
        branchName: row.branchName,
        assignedCounsellor: row.assignedCounsellor,
        email: row.email,
        phone: row.phone,
        mobile: row.mobile,
      });
    }
  });

  const leadsWithoutFutureFollowUp = Array.from(leadMap.values()).filter((lead) => {
    const leadRows = rows.filter((row) => row.leadId === lead.leadId);
    return !leadRows.some(
      (row) =>
        FOLLOW_UP_PENDING_STATUSES.includes(row.status) &&
        row.scheduledAt &&
        new Date(row.scheduledAt).getTime() >= now.getTime()
    );
  });

  return {
    counts: {
      pending: pendingRows.length,
      overdue: overdueFollowUps.length,
      dueToday: todayFollowUps.length,
      completed: completedRows.length,
    },
    overdueFollowUps: overdueFollowUps.slice(0, 10),
    todayFollowUps: todayFollowUps.slice(0, 10),
    leadsWithoutFutureFollowUp: leadsWithoutFutureFollowUp.slice(0, 10),
    leadsOverdueForContact: overdueFollowUps.slice(0, 10),
  };
};

const mapLegacyOutcomeToAction = (outcomeType, stageValue = '') => {
  const normalizedOutcome = normalizeKey(outcomeType);
  const normalizedStage = normalizeKey(stageValue);

  if (normalizedOutcome === 'next_followup_needed') {
    return 'next_followup';
  }
  if (normalizedOutcome === 'converted_to_student') {
    return 'convert_to_student';
  }
  if (['lead_cold', 'cold'].includes(normalizedOutcome)) {
    return 'mark_cold';
  }
  if (
    [
      'closed_not_interested',
      'closed_lost',
      'rejected',
      'not_interested',
      'manual_stop',
      'workflow_stopped',
      'no_response',
    ].includes(normalizedOutcome)
  ) {
    return 'mark_lost';
  }
  if (normalizedStage) {
    return 'change_stage';
  }
  return '';
};

const normalizeFollowUpAction = (payload = {}) =>
  normalizeKey(payload.actionType || payload.nextActionType || '') ||
  mapLegacyOutcomeToAction(payload.outcomeType, payload.stage || payload.status || payload.pipelineStage);

const convertLeadRecordToStudent = async ({ lead, actorId }) => {
  if (lead.studentId || lead.convertedToStudent) {
    throw new Error('Lead is already converted to a student');
  }

  const student = await Student.create({
    companyId: lead.companyId,
    branchId: lead.branchId || null,
    branchName: lead.branchName || '',
    createdByUser: actorId || null,
    leadId: lead._id,
    fullName: formatLeadName(lead),
    firstName: lead.firstName || '',
    lastName: lead.lastName || '',
    email: lead.email || '',
    phone: lead.phone || lead.mobile || '',
    mobile: lead.mobile || lead.phone || '',
    source: lead.source || 'lead_conversion',
    stream: lead.stream || '',
    interestedCourse: lead.interestedCourse || '',
    preferredLocation: lead.preferredLocation || '',
    guardianName: lead.guardianName || '',
    guardianContact: lead.guardianContact || '',
    serviceType: lead.serviceType || 'consultancy',
    assignedCounselor: lead.assignedCounsellor || null,
    leadSnapshot: lead.toObject(),
    status: 'prospect',
  });

  lead.studentId = student._id;
  lead.convertedToStudent = true;
  lead.isConverted = true;
  lead.convertedAt = new Date();
  lead.recordType = 'student';
  lead.stage = 'enrolled';
  lead.status = 'enrolled';
  lead.pipelineStage = 'enrolled';
  lead.currentStage = 'enrolled';
  lead._currentActorId = actorId || null;
  appendLeadActivity(lead, 'converted_to_student', 'Lead converted to student', {
    studentId: student._id,
  });
  await lead.save();

  return student;
};

exports.getWorkflowOptions = async (req, res) => {
  try {
    const [workflows, leadStages, applicationStages] = await Promise.all([
      CountryWorkflow.find({ companyId: req.companyId, isActive: true }).sort({ country: 1 }).lean(),
      getTenantLeadStages(req.companyId),
      getTenantApplicationStages(req.companyId),
    ]);

    return sendSuccess(res, 200, 'Lead workflows retrieved successfully', {
      workflows,
      leadStages,
      applicationStages,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch lead workflows', error.message);
  }
};

exports.getLeadQueues = async (req, res) => {
  try {
    return sendSuccess(res, 200, 'Lead queues retrieved successfully', {
      queues: await buildLeadQueueSummary(req),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch lead queues', error.message);
  }
};

exports.getLeads = async (req, res) => {
  try {
    const page = toPositiveInt(req.query.page, 1);
    const limit = toPositiveInt(req.query.limit, DEFAULT_PAGE_SIZE, {
      min: 1,
      max: MAX_PAGE_SIZE,
    });
    const skip = (page - 1) * limit;
    const query = await getScopedLeadFilter(req, await buildOperationalLeadFilters(req));
    const [leads, total] = await Promise.all([
      Lead.find(query)
        .populate('createdByUser', 'name email role primaryRoleKey')
        .populate('assignedCounsellor', 'name email role primaryRoleKey')
        .populate('primaryAssigneeId', 'name email role primaryRoleKey')
        .populate('ownerUserId', 'name email role primaryRoleKey')
        .populate('assigneeIds', 'name email role primaryRoleKey')
        .populate('branchId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Lead.countDocuments(query),
    ]);

    return sendSuccess(res, 200, 'Leads retrieved successfully', {
      leads,
      queues: await buildLeadQueueSummary(req),
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch leads', error.message);
  }
};

exports.createLead = async (req, res) => {
  try {
    const companyId = new mongoose.Types.ObjectId(req.companyId);
    const payload = pickLeadPayload(req.body, { allowNotes: true });

    const name = String(payload.name || '').trim();
    const firstName = String(payload.firstName || '').trim();
    const normalizedName = firstName ? { firstName, lastName: String(payload.lastName || '').trim() } : splitFullName(name);
    const mobile = String(payload.mobile || payload.phone || '').trim();
    const interestedFor = String(payload.interestedFor || '').trim();
    const courseLevel = String(payload.courseLevel || payload.preferredStudyLevel || '').trim();
    const stream = String(payload.stream || '').trim();

    // Check if we have either a full name OR firstName+lastName
    const hasValidName = name || (firstName && normalizedName.firstName);

    if (
      !hasValidName ||
      !mobile ||
      !interestedFor ||
      !courseLevel ||
      !stream ||
      (!payload.branchId && !payload.branchName)
    ) {
      return sendError(
        res,
        400,
        'Lead name, mobile, interested for, course level, stream, and branch are required'
      );
    }

    const duplicateLead = await findDuplicateLead({
      companyId,
      phone: payload.phone,
      mobile: payload.mobile,
      email: payload.email,
    });

    if (duplicateLead) {
      return sendError(res, 409, 'A lead with the same phone or email already exists', {
        duplicateLead,
      });
    }

    const [branchContext, assignee] = await Promise.all([
      ensureBranchContext({
        companyId,
        branchId: payload.branchId,
        branchName: payload.branchName,
      }),
      ensureAssignee({
        companyId,
        assigneeId: payload.assignedCounsellor || payload.assignedTo || payload.primaryAssigneeId,
      }),
    ]);

    const lead = new Lead({
      ...payload,
      firstName: normalizedName.firstName,
      lastName: normalizedName.lastName,
      name,
      companyId,
      branchId: branchContext.branchId,
      branchName: branchContext.branchName,
      createdByUser: req.user?._id || null,
      ownerUserId: assignee?._id || req.user?._id || null,
      status: await normalizeLeadStatus(
        req.companyId,
        payload.stage || payload.status || payload.pipelineStage || 'new'
      ),
      notes: Array.isArray(payload.notes)
        ? payload.notes
          .filter((note) => String(note?.content || '').trim())
          .map((note) => ({
            content: String(note.content).trim(),
            createdBy: req.user?._id || null,
            createdAt: new Date(),
          }))
        : [],
    });

    lead._currentActorId = req.user?._id || null;
    scoreLead(lead);
    appendLeadActivity(lead, 'lead_created', `Lead created for ${name}`);

    // Set the correct createdByUser
    // This is already set in the constructor

    await lead.save();
    const assignments = await savePrimaryAssignment({
      companyId,
      lead,
      assignee,
      actorId: req.user?._id || null,
    });
    const hydratedLead = await Lead.findById(lead._id)
      .populate('assignedCounsellor', 'name email role primaryRoleKey')
      .populate('branchId', 'name');

    return sendSuccess(res, 201, 'Lead created successfully', {
      lead: hydratedLead,
      assignments,
    });
  } catch (error) {
    return sendError(res, error?.code === 11000 ? 409 : 400, 'Failed to create lead', error.message);
  }
};

exports.getLeadById = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }))
      .populate('assignedCounsellor', 'name email role primaryRoleKey')
      .populate('branchId', 'name');

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    return sendSuccess(res, 200, 'Lead retrieved successfully', {
      lead,
      assignments: await getAssignmentsForLead(req.companyId, lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch lead', error.message);
  }
};

exports.updateLead = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const payload = pickLeadPayload(req.body);
    if (typeof payload.name !== 'undefined' && typeof payload.firstName === 'undefined') {
      const normalizedName = splitFullName(payload.name);
      payload.firstName = normalizedName.firstName;
      payload.lastName = normalizedName.lastName;
    }
    const duplicateLead = await findDuplicateLead({
      companyId: lead.companyId,
      phone: payload.phone,
      mobile: payload.mobile,
      email: payload.email,
      excludeId: lead._id,
    });

    if (duplicateLead) {
      return sendError(res, 409, 'A lead with the same phone or email already exists', {
        duplicateLead,
      });
    }

    const [branchContext, assignee] = await Promise.all([
      ensureBranchContext({
        companyId: lead.companyId,
        branchId: payload.branchId,
        branchName: payload.branchName,
      }),
      typeof payload.assignedCounsellor !== 'undefined' ||
        typeof payload.assignedTo !== 'undefined' ||
        typeof payload.primaryAssigneeId !== 'undefined'
        ? ensureAssignee({
          companyId: lead.companyId,
          assigneeId: payload.assignedCounsellor || payload.assignedTo || payload.primaryAssigneeId,
        })
        : Promise.resolve(undefined),
    ]);

    Object.entries(payload).forEach(([key, value]) => {
      if (
        [
          'assignedCounsellor',
          'assignedTo',
          'primaryAssigneeId',
          'branchId',
          'branchName',
          'stage',
          'status',
          'pipelineStage',
        ].includes(key)
      ) {
        return;
      }
      lead[key] = value;
    });

    if (typeof payload.branchId !== 'undefined' || typeof payload.branchName !== 'undefined') {
      lead.branchId = branchContext.branchId;
      lead.branchName = branchContext.branchName;
    }

    const requestedStage = payload.stage || payload.status || payload.pipelineStage || '';

    const assignments =
      typeof assignee !== 'undefined'
        ? await savePrimaryAssignment({
          companyId: lead.companyId,
          lead,
          assignee,
          actorId: req.user?._id || null,
        })
        : await getAssignmentsForLead(req.companyId, lead);

    lead._currentActorId = req.user?._id || null;
    scoreLead(lead);

    if (requestedStage) {
      await ensureDefaultFunnelSetup(req.companyId);
      await moveLeadToStage({
        companyId: req.companyId,
        lead,
        stageIdentifier: requestedStage,
        actor: req.user,
        payload: req.body,
      });
    }

    appendLeadActivity(lead, 'lead_updated', 'Lead updated', {
      updatedFields: Object.keys(payload),
    });
    await lead.save();

    const hydratedLead = await Lead.findById(lead._id)
      .populate('assignedCounsellor', 'name email role primaryRoleKey')
      .populate('branchId', 'name');

    return sendSuccess(res, 200, 'Lead updated successfully', {
      lead: hydratedLead,
      assignments,
    });
  } catch (error) {
    return sendError(res, error?.code === 11000 ? 409 : 400, 'Failed to update lead', error.message);
  }
};

exports.deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.deletedAt = new Date();
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'lead_updated', 'Lead archived');
    await lead.save();

    return sendSuccess(res, 200, 'Lead deleted successfully');
  } catch (error) {
    return sendError(res, 400, 'Failed to delete lead', error.message);
  }
};

exports.getPipeline = async (req, res) => {
  try {
    const [stages, leads] = await Promise.all([
      getTenantLeadStages(req.companyId),
      Lead.find(
        await getScopedLeadFilter(
          req,
          mergeFiltersWithAnd(
            buildObjectIdFilter('branchId', req.query.branchId),
            await buildOperationalLeadFilters(req, { ignoreQueue: true })
          )
        )
      )
        .populate('assignedCounsellor', 'name email role primaryRoleKey')
        .populate('branchId', 'name')
        .sort({ createdAt: -1 }),
    ]);

    const pipeline = stages.reduce((accumulator, stage) => {
      accumulator[stage.key] = { count: 0, leads: [] };
      return accumulator;
    }, {});

    leads.forEach((lead) => {
      const stageKey = normalizeKey(lead.stage || lead.status || lead.pipelineStage || 'new');
      if (!pipeline[stageKey]) {
        pipeline[stageKey] = { count: 0, leads: [] };
      }
      pipeline[stageKey].count += 1;
      pipeline[stageKey].leads.push(lead);
    });

    return sendSuccess(res, 200, 'Pipeline retrieved successfully', {
      stages,
      pipeline,
      queues: await buildLeadQueueSummary(req),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load lead pipeline', error.message);
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    await ensureDefaultFunnelSetup(req.companyId);
    await moveLeadToStage({
      companyId: req.companyId,
      lead,
      stageIdentifier: req.body.stage || req.body.status || req.body.pipelineStage,
      actor: req.user,
      payload: req.body,
    });

    return sendSuccess(res, 200, 'Lead status updated successfully', {
      lead,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to update lead status', error.message);
  }
};

exports.scheduleFollowUp = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await getScopedLeadFilter(req, { _id: req.params.id }, 'followups')
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const scheduledAt = req.body.scheduledAt || req.body.date;
    if (!scheduledAt) {
      return sendError(res, 400, 'Follow-up date and time is required');
    }

    lead.followUps = Array.isArray(lead.followUps) ? lead.followUps : [];
    lead.followUps.push({
      scheduledAt: new Date(scheduledAt),
      scheduledBy: req.user?._id || null,
      type: req.body.type || 'call',
      notes: String(req.body.notes || '').trim(),
      status: 'pending',
    });
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'followup_scheduled', 'Follow-up scheduled', {
      scheduledAt,
      type: req.body.type || 'call',
    });
    await lead.save();

    return sendSuccess(res, 200, 'Follow-up scheduled successfully', {
      lead,
      followUp: lead.followUps[lead.followUps.length - 1],
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to schedule follow-up', error.message);
  }
};

exports.getLeadFollowUps = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await getScopedLeadFilter(req, { _id: req.params.id }, 'followups')
    )
      .populate('assignedCounsellor', 'name email role primaryRoleKey')
      .populate('branchId', 'name');

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    if (refreshLeadFollowUpStatuses(lead)) {
      await lead.save();
    }

    return sendSuccess(res, 200, 'Lead follow-ups retrieved successfully', {
      followUps: (lead.followUps || []).map((followUp) => toFollowUpRow(lead, followUp)),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch lead follow-ups', error.message);
  }
};

exports.getFollowUps = async (req, res) => {
  try {
    const page = toPositiveInt(req.query.page, 1);
    const limit = toPositiveInt(req.query.limit, DEFAULT_PAGE_SIZE, {
      min: 1,
      max: MAX_PAGE_SIZE,
    });
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = normalizeKey(req.query.status);
    const rows = await loadVisibleFollowUpRows({
      req,
      moduleKey: 'followups',
      extraFilters: buildObjectIdFilter('branchId', req.query.branchId),
    });
    const filtered = rows.filter((row) => {
      const matchesSearch =
        !search ||
        [
          row.leadName,
          row.email,
          row.phone,
          row.mobile,
          row.branchName,
          row.assignedCounsellor?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);
      const matchesStatus =
        !status ||
        row.status === status ||
        row.urgency === status ||
        row.outcomeType === status;

      return matchesSearch && matchesStatus;
    });

    return sendSuccess(res, 200, 'Follow-ups retrieved successfully', {
      followUps: filtered.slice((page - 1) * limit, page * limit),
      pagination: {
        page,
        limit,
        total: filtered.length,
        pages: Math.max(Math.ceil(filtered.length / limit), 1),
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch follow-ups', error.message);
  }
};

exports.getDueFollowUps = async (req, res) => {
  try {
    const rows = await loadVisibleFollowUpRows({
      req,
      moduleKey: 'followups',
      onlyPending: true,
      extraFilters: buildObjectIdFilter('branchId', req.query.branchId),
    });
    return sendSuccess(res, 200, 'Due follow-ups retrieved successfully', {
      overdue: rows.filter((row) => row.urgency === 'overdue'),
      dueToday: rows.filter((row) => row.urgency === 'due_today'),
      upcoming: rows.filter((row) => row.urgency === 'upcoming'),
      pending: rows.filter((row) => row.status === 'pending'),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch due follow-ups', error.message);
  }
};

exports.getFollowUpDashboardSummary = async (req, res) => {
  try {
    return sendSuccess(
      res,
      200,
      'Follow-up summary retrieved successfully',
      buildFollowUpSummary(
        await loadVisibleFollowUpRows({
          req,
          moduleKey: 'dashboards',
          extraFilters: buildObjectIdFilter('branchId', req.query.branchId),
        })
      )
    );
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch follow-up summary', error.message);
  }
};

exports.triggerReminderSweep = async (req, res) => {
  try {
    return sendSuccess(res, 200, 'Follow-up reminder sweep completed', await runReminderSweep());
  } catch (error) {
    return sendError(res, 500, 'Failed to run reminder sweep', error.message);
  }
};

exports.completeFollowUp = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await getScopedLeadFilter(req, { _id: req.params.id }, 'followups')
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const followUp = lead.followUps.id(req.params.followUpId);
    if (!followUp) {
      return sendError(res, 404, 'Follow-up not found');
    }

    if (!FOLLOW_UP_PENDING_STATUSES.includes(followUp.status)) {
      return sendError(res, 400, 'Follow-up is already completed');
    }

    const completionNotes = String(req.body.completionNotes || req.body.notes || '').trim();
    const completionMethod =
      req.body.completionMethod || req.body.followUpMethod || followUp.type || 'call';
    const parsedNextFollowUpDate = req.body.nextFollowUpDate
      ? new Date(req.body.nextFollowUpDate)
      : null;
    const nextFollowUpDate =
      parsedNextFollowUpDate && !Number.isNaN(parsedNextFollowUpDate.getTime())
        ? parsedNextFollowUpDate
        : null;
    const requestedStage = req.body.stage || req.body.status || req.body.pipelineStage || '';
    const actionType = normalizeFollowUpAction({
      ...req.body,
      stage: requestedStage,
    });

    if (!completionNotes) {
      return sendError(res, 400, 'Notes are required before completing a follow-up');
    }

    if (
      !['next_followup', 'change_stage', 'convert_to_student', 'mark_cold', 'mark_lost'].includes(
        actionType
      )
    ) {
      return sendError(
        res,
        400,
        'Follow-up completion requires one next action: next follow-up, change stage, convert to student, mark cold, or mark lost'
      );
    }

    if (actionType === 'next_followup' && !nextFollowUpDate) {
      return sendError(res, 400, 'Next follow-up date is required for the selected action');
    }

    if (actionType === 'change_stage' && !requestedStage) {
      return sendError(res, 400, 'A lead stage is required when the next action is change stage');
    }

    followUp.status = 'completed';
    followUp.completedAt = new Date();
    followUp.completedBy = req.user?._id || null;
    followUp.outcomeType =
      actionType === 'next_followup'
        ? 'next_followup_needed'
        : actionType === 'convert_to_student'
          ? 'converted_to_student'
          : actionType === 'mark_cold'
            ? 'lead_cold'
            : actionType === 'mark_lost'
              ? 'closed_lost'
              : req.body.outcomeType || 'other';
    followUp.completionNotes = completionNotes;
    followUp.completionMethod = completionMethod;
    followUp.followUpTime = String(req.body.followUpTime || '').trim() || followUp.followUpTime || '';
    followUp.nextFollowUpDate = nextFollowUpDate;

    if (nextFollowUpDate && actionType === 'next_followup') {
      lead.followUps.push({
        scheduledAt: nextFollowUpDate,
        scheduledBy: req.user?._id || null,
        type: completionMethod,
        notes: completionNotes || 'Auto-created from completed follow-up',
        status: 'pending',
      });
    }

    if (actionType === 'change_stage') {
      await ensureDefaultFunnelSetup(req.companyId);
      await moveLeadToStage({
        companyId: req.companyId,
        lead,
        stageIdentifier: requestedStage,
        actor: req.user,
        payload: {
          ...req.body,
          notes: completionNotes,
        },
      });
    }

    if (actionType === 'convert_to_student') {
      await convertLeadRecordToStudent({
        lead,
        actorId: req.user?._id || null,
      });
    }

    if (actionType === 'mark_cold') {
      lead.isColdLead = true;
      lead.isLost = false;
      lead.followupCycleActive = false;
      lead.nextFollowUp = null;
      lead.nextFollowUpAt = null;
      lead.nextFollowupAt = null;
      followUp.closingReason = String(req.body.coldReason || '').trim() || completionNotes;
    }

    if (actionType === 'mark_lost') {
      await ensureDefaultFunnelSetup(req.companyId);
      await moveLeadToStage({
        companyId: req.companyId,
        lead,
        stageIdentifier: 'lost',
        actor: req.user,
        payload: {
          ...req.body,
          notes: completionNotes,
          lostReasonLabel:
            req.body.lostReasonLabel ||
            req.body.closingReason ||
            req.body.lostReason ||
            completionNotes,
        },
      });
      lead.isColdLead = false;
      followUp.closingReason =
        String(req.body.lostReasonLabel || req.body.closingReason || req.body.lostReason || '')
          .trim() || completionNotes;
    }

    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'followup_completed', 'Follow-up completed', {
      followUpId: followUp._id,
      actionType,
      outcomeType: followUp.outcomeType,
      nextStage: requestedStage || '',
      nextFollowUpDate,
    });
    await lead.save();

    return sendSuccess(res, 200, 'Follow-up completed successfully', {
      lead,
      followUp,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to complete follow-up', error.message);
  }
};

exports.assignCounsellor = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const assignee = await ensureAssignee({
      companyId: lead.companyId,
      assigneeId: req.body.counsellorId || req.body.userId,
    });

    if (!assignee) {
      return sendError(res, 404, 'Assigned user not found in your company');
    }

    const assignments = await savePrimaryAssignment({
      companyId: lead.companyId,
      lead,
      assignee,
      actorId: req.user?._id || null,
      note: req.body.reason || '',
    });
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'assignment_changed', 'Lead assigned');
    await lead.save();

    return sendSuccess(res, 200, 'Lead assigned successfully', {
      lead,
      assignments,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to assign lead', error.message);
  }
};

exports.getAssignments = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    return sendSuccess(res, 200, 'Lead assignments retrieved successfully', {
      assignments: await getAssignmentsForLead(req.companyId, lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch assignments', error.message);
  }
};

exports.saveAssignments = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const assignee = await ensureAssignee({
      companyId: lead.companyId,
      assigneeId:
        req.body.counsellorId ||
        req.body.userId ||
        req.body.assignments?.find((assignment) => assignment?.isPrimary)?.userId ||
        req.body.assignments?.[0]?.userId,
    });

    const assignments = await savePrimaryAssignment({
      companyId: lead.companyId,
      lead,
      assignee,
      actorId: req.user?._id || null,
      note: req.body.note || req.body.reason || '',
    });
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'assignment_changed', 'Lead assignments saved');
    await lead.save();

    return sendSuccess(res, 200, 'Lead assignments saved successfully', {
      lead,
      assignments,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to save assignments', error.message);
  }
};

exports.removeAssignment = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    await LeadAssignment.updateMany(
      {
        companyId: req.companyId,
        leadId: lead._id,
        $or: [{ _id: req.params.assignmentId }, { userId: req.params.assignmentId }],
        active: true,
      },
      {
        $set: {
          active: false,
          isPrimary: false,
          unassignedAt: new Date(),
          unassignedBy: req.user?._id || null,
        },
      }
    );

    lead.assignedCounsellor = null;
    lead.assignedTo = null;
    lead.primaryAssigneeId = null;
    lead.assigneeIds = [];
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'assignment_changed', 'Lead assignment removed');
    await lead.save();

    return sendSuccess(res, 200, 'Lead assignment removed successfully', {
      lead,
      assignments: [],
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to remove assignment', error.message);
  }
};

exports.addNote = async (req, res) => {
  try {
    const content = String(req.body.content || '').trim();
    if (!content) {
      return sendError(res, 400, 'Note content is required');
    }

    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.notes = Array.isArray(lead.notes) ? lead.notes : [];
    lead.notes.push({
      content,
      createdBy: req.user?._id || null,
      createdAt: new Date(),
    });
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'note_added', 'Lead note added');
    await lead.save();

    return sendSuccess(res, 200, 'Lead note added successfully', {
      lead,
      note: lead.notes[lead.notes.length - 1],
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to add note', error.message);
  }
};

exports.convertToStudent = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const student = await convertLeadRecordToStudent({
      lead,
      actorId: req.user?._id || null,
    });

    return sendSuccess(res, 201, 'Lead converted to student successfully', {
      lead,
      student,
    });
  } catch (error) {
    return sendError(res, error?.code === 11000 ? 409 : 400, 'Failed to convert lead', error.message);
  }
};

exports.recalculateScore = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const scoring = scoreLead(lead);
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'score_updated', 'Lead score recalculated', scoring);
    await lead.save();

    return sendSuccess(res, 200, 'Lead score recalculated successfully', {
      lead,
      scoring,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to recalculate lead score', error.message);
  }
};

exports.lockOwnership = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.ownershipLocked = true;
    lead.ownershipLockedBy = req.user?._id || null;
    lead.ownershipLockedAt = new Date();
    lead.ownershipLockReason = String(req.body.reason || '').trim();
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'ownership_locked', 'Lead ownership locked');
    await lead.save();

    return sendSuccess(res, 200, 'Lead ownership locked successfully', {
      lead,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to lock lead ownership', error.message);
  }
};

exports.unlockOwnership = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.ownershipLocked = false;
    lead.ownershipLockedBy = null;
    lead.ownershipLockedAt = null;
    lead.ownershipLockReason = '';
    lead._currentActorId = req.user?._id || null;
    appendLeadActivity(lead, 'ownership_unlocked', 'Lead ownership unlocked');
    await lead.save();

    return sendSuccess(res, 200, 'Lead ownership unlocked successfully', {
      lead,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to unlock lead ownership', error.message);
  }
};

exports.getActivities = async (req, res) => {
  try {
    const lead = await Lead.findOne(await getScopedLeadFilter(req, { _id: req.params.id }));
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    return sendSuccess(res, 200, 'Lead activities retrieved successfully', {
      activities: lead.activities || [],
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch lead activities', error.message);
  }
};

exports.getTransferHistory = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await getScopedLeadFilter(req, { _id: req.params.id }, 'transfers')
    );
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    return sendSuccess(res, 200, 'Lead transfer history retrieved successfully', {
      transfers: lead.transferHistory || [],
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch transfer history', error.message);
  }
};

/**
 * Get AI Insights and intelligence metrics for leads
 * GET /api/leads/ai-insights
 */
exports.getAiInsights = async (req, res) => {
  try {
    // Ensure correct casting for the aggregation pipeline
    const companyId = new mongoose.Types.ObjectId(req.companyId);

    // Run metrics aggregation
    const stats = await Lead.aggregate([
      { $match: { companyId, aiScore: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          averageScore: { $avg: '$aiScore' },
          totalScoredLeads: { $sum: 1 },
          hot: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'hot'] }, 1, 0] } },
          warm: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'warm'] }, 1, 0] } },
          cold: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'cold'] }, 1, 0] } },
          high_intent: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'high_intent'] }, 1, 0] } },
          at_risk: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'at_risk'] }, 1, 0] } }
        }
      }
    ]);

    const metrics = stats[0] || {};

    // Fetch top priority leads
    const topLeads = await Lead.find({ companyId, aiScore: { $gt: 0 } })
      .sort({ aiScore: -1 })
      .limit(10)
      .select('name email aiScore aiScoreLabel aiConfidence');

    res.json({
      averageScore: metrics.averageScore || 0,
      totalScoredLeads: metrics.totalScoredLeads || 0,
      temperatureBreakdown: {
        hot: metrics.hot || 0,
        warm: metrics.warm || 0,
        cold: metrics.cold || 0,
        high_intent: metrics.high_intent || 0,
        at_risk: metrics.at_risk || 0
      },
      topLeads
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to fetch AI insights' });
  }
};
