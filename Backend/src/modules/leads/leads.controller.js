const mongoose = require('mongoose');
const Lead = require('../../../models/Lead');
const FunnelStage = require('../../../models/FunnelStage');
const LeadStageHistory = require('../../../models/LeadStageHistory');
const User = require('../../../models/User');
const CountryWorkflow = require('../../../models/CountryWorkflow');
const { sendSuccess, sendError } = require('../../../utils/responseHandler');
const {
  ensureDefaultCountryWorkflows,
} = require('../../../services/countryWorkflow.service');
const { runReminderSweep } = require('../../../services/followUpReminder.service');
const {
  buildScopedClause,
  mergeFiltersWithAnd,
  toObjectIdString,
} = require('../../../services/accessControl.service');
const {
  normalizeOutcomeType,
  requiresNextFollowUp,
  resolvePolicy,
  validateNextFollowUpSchedule,
} = require('../../../services/followUpPolicy.service');
const {
  getNearestValidFollowUpSlot,
  mergeDateAndTime,
  resolveWorkingSchedule,
} = require('../../../services/workingSchedule.service');
const { createNotification } = require('../../../services/notification.service');
const refactoredLeadController = require('../../../controllers/lead.controller.refactored');

const LEAD_POPULATE = [
  { path: 'assignedCounsellor', select: 'name email role primaryRoleKey branchId' },
  { path: 'assignedTo', select: 'name email role primaryRoleKey branchId' },
  { path: 'primaryAssigneeId', select: 'name email role primaryRoleKey branchId' },
  { path: 'assigneeIds', select: 'name email role primaryRoleKey branchId' },
  { path: 'branchId', select: 'name code isHeadOffice' },
  { path: 'activeBranchId', select: 'name code isHeadOffice' },
  { path: 'followUps.scheduledBy', select: 'name email role primaryRoleKey branchId' },
  { path: 'followUps.completedBy', select: 'name email role primaryRoleKey branchId' },
];

const toObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(value) ? new mongoose.Types.ObjectId(value) : null;

const toPlain = (value) =>
  value && typeof value.toObject === 'function'
    ? value.toObject({ virtuals: true })
    : value;

const uniqIds = (values = []) =>
  Array.from(new Set(values.map((value) => toObjectIdString(value)).filter(Boolean)));

const formatLeadName = (lead = {}) =>
  lead.fullName ||
  lead.name ||
  `${lead.firstName || ''} ${lead.lastName || ''}`.trim() ||
  'Lead';

const getScopedBranchFilter = (value) => {
  const branchId = toObjectId(value);
  if (!branchId) {
    return {};
  }

  return {
    $or: [{ activeBranchId: branchId }, { branchId }],
  };
};

const buildLeadScope = async (req, moduleKey = 'leads', extra = {}) =>
  mergeFiltersWithAnd(
    {
      companyId: new mongoose.Types.ObjectId(req.companyId),
      deletedAt: null,
    },
    getScopedBranchFilter(req.query?.branchId),
    await buildScopedClause(req.user, moduleKey, {
      branchField: 'branchId',
      assigneeFields: ['assignedCounsellor', 'assignedTo', 'primaryAssigneeId', 'assigneeIds'],
      creatorFields: ['createdByUser'],
      ownerFields: ['ownerUserId'],
    }),
    extra
  );

const populateLead = async (lead) => {
  if (!lead) {
    return null;
  }

  if (typeof lead.populate === 'function') {
    await lead.populate(LEAD_POPULATE);
    return lead;
  }

  return Lead.populate(lead, LEAD_POPULATE);
};

const addUserToAssignmentMap = (assignmentMap, user, { isPrimary = false } = {}) => {
  if (!user) {
    return;
  }

  const userId = toObjectIdString(user);
  if (!userId) {
    return;
  }

  const existing = assignmentMap.get(userId) || {
    userId,
    userName: user.name || user.fullName || 'User',
    email: user.email || '',
    role: user.primaryRoleKey || user.role || '',
    branchId: toObjectIdString(user.branchId),
    isPrimary: false,
  };

  if (isPrimary) {
    existing.isPrimary = true;
  }

  assignmentMap.set(userId, existing);
};

const buildAssignments = (lead) => {
  const leadValue = toPlain(lead) || {};
  const assignmentMap = new Map();
  const primaryId = toObjectIdString(leadValue.primaryAssigneeId || leadValue.assignedCounsellor);

  addUserToAssignmentMap(assignmentMap, leadValue.primaryAssigneeId, { isPrimary: true });
  addUserToAssignmentMap(assignmentMap, leadValue.assignedCounsellor, { isPrimary: !primaryId });
  addUserToAssignmentMap(assignmentMap, leadValue.assignedTo, {
    isPrimary: toObjectIdString(leadValue.assignedTo) === primaryId,
  });

  (Array.isArray(leadValue.assigneeIds) ? leadValue.assigneeIds : []).forEach((user) => {
    addUserToAssignmentMap(assignmentMap, user, {
      isPrimary: toObjectIdString(user) === primaryId,
    });
  });

  return Array.from(assignmentMap.values());
};

const updateNextFollowUp = (lead) => {
  const nextFollowUp = (lead.followUps || [])
    .filter((item) => ['pending', 'overdue'].includes(item.status))
    .sort((left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt))[0];

  lead.nextFollowUp = nextFollowUp ? nextFollowUp.scheduledAt : null;
  lead.nextFollowupAt = lead.nextFollowUp;
  lead.followupCycleActive =
    Boolean(nextFollowUp) && !lead.convertedToStudent && !lead.isConverted && !lead.isColdLead;
};

const TERMINAL_LEAD_OUTCOMES = new Map([
  ['converted_to_student', { status: 'enrolled', leadStatus: 'converted', isConverted: true }],
  ['converted_to_client', { status: 'enrolled', leadStatus: 'converted', isConverted: true }],
  ['closed_not_interested', { status: 'lost', leadStatus: 'closed' }],
  ['closed_lost', { status: 'lost', leadStatus: 'closed' }],
  ['rejected', { status: 'lost', leadStatus: 'rejected' }],
  ['not_interested', { status: 'lost', leadStatus: 'closed' }],
  ['cold', { status: 'lost', leadStatus: 'cold', isColdLead: true }],
  ['lead_cold', { status: 'lost', leadStatus: 'cold', isColdLead: true }],
  ['manual_stop', { status: 'lost', leadStatus: 'stopped' }],
  ['workflow_stopped', { status: 'lost', leadStatus: 'stopped' }],
]);

const syncLeadFollowUpCycle = (lead) => {
  updateNextFollowUp(lead);
  lead.currentStage = lead.currentStage || lead.pipelineStage || lead.status || 'new';
  if (lead.isConverted || lead.convertedToStudent || lead.studentId) {
    lead.isConverted = true;
    lead.convertedToStudent = true;
    lead.leadStatus = 'converted';
  } else if (lead.isColdLead) {
    lead.leadStatus = 'cold';
  } else if (!lead.followupCycleActive && !lead.nextFollowUp) {
    lead.leadStatus = lead.leadStatus || 'closed';
  } else {
    lead.leadStatus = lead.leadStatus || 'active';
  }
};

const closeOpenFollowUps = (lead, { outcomeType = '', closingReason = '', exceptFollowUpId = null } = {}) => {
  for (const item of lead.followUps || []) {
    const itemId = toObjectIdString(item._id);
    if (exceptFollowUpId && itemId === String(exceptFollowUpId)) {
      continue;
    }
    if (!['pending', 'overdue'].includes(item.status)) {
      continue;
    }
    item.status = 'cancelled';
    item.outcomeType = item.outcomeType || outcomeType || item.outcomeType;
    item.closingReason = closingReason || item.closingReason || '';
  }
  lead.followupCycleActive = false;
  updateNextFollowUp(lead);
};

const applyTerminalOutcomeToLead = (lead, outcomeType = '', closingReason = '') => {
  const normalizedOutcome = normalizeOutcomeType(outcomeType);
  const terminalState = TERMINAL_LEAD_OUTCOMES.get(normalizedOutcome);
  if (!terminalState) {
    return;
  }

  if (terminalState.status) {
    lead.status = terminalState.status;
    lead.pipelineStage = terminalState.status;
  }
  lead.currentStage = lead.pipelineStage || lead.status || lead.currentStage || 'new';
  lead.leadStatus = terminalState.leadStatus || lead.leadStatus || 'closed';
  lead.isColdLead = terminalState.isColdLead === true;
  lead.isConverted = terminalState.isConverted === true || lead.isConverted;
  if (lead.isConverted) {
    lead.convertedToStudent = true;
    lead.convertedAt = lead.convertedAt || new Date();
  }
  if (closingReason && !lead.lostReasonLabel) {
    lead.lostReasonLabel = closingReason;
  }
  closeOpenFollowUps(lead, {
    outcomeType: normalizedOutcome,
    closingReason,
  });
};

const buildLeadJourney = async (companyId, lead) => {
  const [stages, history] = await Promise.all([
    FunnelStage.find({ companyId, isActive: true })
      .sort({ order: 1, createdAt: 1 })
      .populate('responsibleUserId', 'name email role primaryRoleKey branchId')
      .lean(),
    LeadStageHistory.find({ companyId, leadId: lead._id })
      .populate('movedBy', 'name email role primaryRoleKey')
      .sort({ movedAt: 1, createdAt: 1 })
      .lean(),
  ]);

  const currentStageKey =
    lead.currentFunnelStageId?.key ||
    lead.currentStage ||
    lead.pipelineStage ||
    lead.status ||
    'new';
  const currentStage =
    stages.find((stage) => stage.key === currentStageKey) ||
    stages.find((stage) => String(stage._id) === String(lead.currentFunnelStageId || '')) ||
    null;
  const currentOrder = Number(currentStage?.order || 0);
  const completedKeys = new Set(history.map((entry) => entry.toStageKey).filter(Boolean));

  return {
    currentStageKey,
    currentStage,
    availableStages: stages,
    history,
    timeline: stages.map((stage) => {
      const stageHistory = history.find((entry) => entry.toStageKey === stage.key) || null;
      const status =
        stage.key === currentStageKey
          ? 'active'
          : completedKeys.has(stage.key)
            ? 'completed'
            : currentOrder && Number(stage.order || 0) < currentOrder
              ? 'skipped'
              : 'pending';

      return {
        _id: String(stage._id),
        key: stage.key,
        name: stage.name,
        order: stage.order,
        color: stage.color,
        status,
        description: stage.metadata?.description || '',
        responsibleRole: stage.responsibleRole || '',
        responsibleUser: stage.responsibleUserId || null,
        completionRequirements: Array.isArray(stage.completionRequirements)
          ? stage.completionRequirements
          : [],
        nextStageKey: stage.nextStageKey || '',
        autoCreateFollowup: stage.autoCreateFollowup === true,
        notifyOnEntry: stage.notifyOnEntry !== false,
        changedAt: stageHistory?.movedAt || null,
        changedBy: stageHistory?.movedBy || null,
        notes: stageHistory?.notes || '',
      };
    }),
  };
};

const syncOverdueFollowUps = async (lead, now = new Date()) => {
  let changed = false;

  for (const followUp of lead.followUps || []) {
    if (followUp.status !== 'pending') {
      continue;
    }

    if (!followUp.scheduledAt || new Date(followUp.scheduledAt) > now) {
      continue;
    }

    followUp.status = 'overdue';
    followUp.reminderMeta = {
      ...(followUp.reminderMeta || {}),
      isOverdue: true,
    };
    changed = true;
  }

  if (changed) {
    syncLeadFollowUpCycle(lead);
    await lead.save();
    await populateLead(lead);
  }

  return lead;
};

const serializeFollowUp = (lead, followUp) => {
  const leadValue = toPlain(lead) || {};
  const followUpValue = toPlain(followUp) || {};

  return {
    _id: toObjectIdString(followUpValue._id),
    leadId: toObjectIdString(leadValue._id),
    leadName: formatLeadName(leadValue),
    leadEmail: leadValue.email || '',
    leadPhone: leadValue.mobile || leadValue.phone || '',
    branchId: toObjectIdString(leadValue.activeBranchId || leadValue.branchId),
    branchName: leadValue.activeBranchId?.name || leadValue.branchId?.name || leadValue.branchName || '',
    counsellorId: toObjectIdString(
      leadValue.primaryAssigneeId || leadValue.assignedCounsellor || leadValue.assignedTo
    ),
    counsellorName:
      leadValue.primaryAssigneeId?.name ||
      leadValue.assignedCounsellor?.name ||
      leadValue.assignedTo?.name ||
      '',
    counsellorEmail:
      leadValue.primaryAssigneeId?.email ||
      leadValue.assignedCounsellor?.email ||
      leadValue.assignedTo?.email ||
      '',
    scheduledAt: followUpValue.scheduledAt,
    dueAt: followUpValue.dueAt || followUpValue.scheduledAt,
    status: followUpValue.status,
    type: followUpValue.type || 'call',
    method: followUpValue.completionMethod || followUpValue.type || 'call',
    notes: followUpValue.notes || '',
    completedAt: followUpValue.completedAt || null,
    completedBy: followUpValue.completedBy || null,
    completionNotes: followUpValue.completionNotes || '',
    outcomeType: followUpValue.outcomeType || '',
    nextFollowUpDate: followUpValue.nextFollowUpDate || null,
    nextFollowUpId: toObjectIdString(followUpValue.nextFollowUpId),
    assignedTo: toObjectIdString(followUpValue.assignedTo),
    sourceStage: followUpValue.sourceStage || '',
    closingReason: followUpValue.closingReason || '',
    reminderSentAt: followUpValue.reminderSentAt || null,
    escalationSentAt: followUpValue.escalationSentAt || null,
    reminderMeta: followUpValue.reminderMeta || {},
  };
};

const resolveLeadAssigneeIds = (lead, overrides = {}) =>
  uniqIds([
    ...(Array.isArray(overrides.assigneeIds) ? overrides.assigneeIds : []),
    overrides.primaryAssigneeId,
    overrides.assignedCounsellor,
    overrides.assignedTo,
    ...(Array.isArray(lead?.assigneeIds) ? lead.assigneeIds : []),
    lead?.primaryAssigneeId,
    lead?.assignedCounsellor,
    lead?.assignedTo,
  ]);

const resolveAssignableUsers = async (companyId, userIds = []) => {
  const ids = uniqIds(userIds).map((value) => new mongoose.Types.ObjectId(value));
  if (!ids.length) {
    return [];
  }

  return User.find({
    _id: { $in: ids },
    companyId: new mongoose.Types.ObjectId(companyId),
    isActive: true,
  })
    .select('name email role primaryRoleKey branchId')
    .lean();
};

const buildLeadSearchFilter = (search) => {
  if (!search) {
    return {};
  }

  return {
    $or: [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
      { mobile: { $regex: search, $options: 'i' } },
    ],
  };
};

const buildLeadFilterExtras = (query = {}) => {
  const extras = {};

  if (query.status) {
    extras.status = query.status;
  }
  if (query.source) {
    extras.source = query.source;
  }
  if (query.category) {
    extras.leadCategory = query.category;
  }
  if (query.counsellor && mongoose.Types.ObjectId.isValid(query.counsellor)) {
    extras.assignedCounsellor = new mongoose.Types.ObjectId(query.counsellor);
  }
  if (query.fromDate || query.toDate) {
    extras.createdAt = {};
    if (query.fromDate) {
      extras.createdAt.$gte = new Date(query.fromDate);
    }
    if (query.toDate) {
      extras.createdAt.$lte = new Date(query.toDate);
    }
  }

  return extras;
};

const sanitizeLeadPayload = (payload = {}) => {
  const nextPayload = { ...payload };

  delete nextPayload._id;
  delete nextPayload.companyId;
  delete nextPayload.deletedAt;
  delete nextPayload.createdAt;
  delete nextPayload.updatedAt;
  delete nextPayload.initialNote;

  return nextPayload;
};

const normalizeLeadNamePayload = (payload = {}) => {
  const nextPayload = { ...payload };
  const rawName = String(nextPayload.name || '').trim();

  if ((!nextPayload.firstName || !String(nextPayload.firstName).trim()) && rawName) {
    const parts = rawName.split(/\s+/);
    nextPayload.firstName = parts.shift();
    if (!nextPayload.lastName) {
      nextPayload.lastName = parts.join(' ');
    }
  }

  if (!nextPayload.name && (nextPayload.firstName || nextPayload.lastName)) {
    nextPayload.name = `${nextPayload.firstName || ''} ${nextPayload.lastName || ''}`.trim();
  }

  return nextPayload;
};

const normalizeLeadNotesPayload = (payload = {}, options = {}) => {
  const { createdBy = null, includeInitialNote = false } = options;
  const nextPayload = { ...payload };

  const toNoteEntry = (value) => {
    if (typeof value === 'string') {
      const content = value.trim();
      if (!content) {
        return null;
      }

      return {
        content,
        ...(createdBy ? { createdBy } : {}),
      };
    }

    if (value && typeof value === 'object') {
      const content = String(value.content || '').trim();
      if (!content) {
        return null;
      }

      return {
        ...value,
        content,
        createdBy: value.createdBy || createdBy || undefined,
      };
    }

    return null;
  };

  let notes = [];

  if (Array.isArray(nextPayload.notes)) {
    notes = nextPayload.notes.map(toNoteEntry).filter(Boolean);
  } else if (nextPayload.notes) {
    const normalized = toNoteEntry(nextPayload.notes);
    if (normalized) {
      notes = [normalized];
    }
  } else if (includeInitialNote && nextPayload.initialNote) {
    const normalized = toNoteEntry(nextPayload.initialNote);
    if (normalized) {
      notes = [normalized];
    }
  }

  if (notes.length) {
    nextPayload.notes = notes;
  } else {
    delete nextPayload.notes;
  }

  return nextPayload;
};

exports.getWorkflowOptions = async (req, res) => {
  try {
    await ensureDefaultCountryWorkflows(req.companyId);

    const workflows = await CountryWorkflow.find({
      companyId: new mongoose.Types.ObjectId(req.companyId),
      isActive: true,
    })
      .sort({ country: 1 })
      .lean();

    return sendSuccess(res, 200, 'Country workflows fetched successfully', { workflows });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch country workflows', error.message);
  }
};

exports.getPipeline = async (req, res) => {
  try {
    const scope = await buildLeadScope(req, 'leads');
    const pipeline = await Lead.aggregate([
      { $match: scope },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalScore: { $sum: '$leadScore' },
          leads: {
            $push: {
              _id: '$_id',
              name: '$name',
              firstName: '$firstName',
              lastName: '$lastName',
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return sendSuccess(res, 200, 'Pipeline retrieved successfully', { pipeline });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch pipeline', error.message);
  }
};

exports.getLeads = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const pageValue = Math.max(parseInt(page, 10) || 1, 1);
    const limitValue = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

    const scope = mergeFiltersWithAnd(
      await buildLeadScope(req, 'leads'),
      buildLeadFilterExtras(req.query),
      buildLeadSearchFilter(search)
    );

    const sortFieldWhitelist = new Set([
      'createdAt',
      'updatedAt',
      'status',
      'leadScore',
      'firstName',
      'lastName',
      'name',
      'nextFollowUp',
    ]);
    const safeSortBy = sortFieldWhitelist.has(String(sortBy)) ? String(sortBy) : 'createdAt';
    const sortDirection = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

    const [leads, total] = await Promise.all([
      Lead.find(scope)
        .populate(LEAD_POPULATE.slice(0, 6))
        .sort({ [safeSortBy]: sortDirection })
        .skip((pageValue - 1) * limitValue)
        .limit(limitValue)
        .lean(),
      Lead.countDocuments(scope),
    ]);

    return sendSuccess(res, 200, 'Leads retrieved successfully', {
      leads,
      total,
      totalPages: Math.ceil(total / limitValue) || 1,
      currentPage: pageValue,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch leads', error.message);
  }
};

exports.createLead = async (req, res) => {
  try {
    const payload = normalizeLeadNotesPayload(
      normalizeLeadNamePayload(sanitizeLeadPayload(req.body)),
      {
        createdBy: req.user?._id,
        includeInitialNote: true,
      }
    );
    const branchId = toObjectId(payload.activeBranchId || payload.branchId);
    const primaryAssigneeId = toObjectId(
      payload.primaryAssigneeId || payload.assignedCounsellor || payload.assignedTo || payload.counsellorId
    );

    const assigneeIds = resolveLeadAssigneeIds({}, {
      assigneeIds: payload.assigneeIds,
      primaryAssigneeId,
      assignedCounsellor: primaryAssigneeId,
      assignedTo: primaryAssigneeId,
    });

    const lead = await Lead.create({
      ...payload,
      companyId: new mongoose.Types.ObjectId(req.companyId),
      createdByUser: req.user?._id,
      ownerUserId: primaryAssigneeId || req.user?._id || null,
      branchId: branchId || payload.branchId || null,
      activeBranchId: branchId || payload.activeBranchId || payload.branchId || null,
      primaryAssigneeId: primaryAssigneeId || null,
      assignedCounsellor: primaryAssigneeId || null,
      assignedTo: primaryAssigneeId || null,
      assigneeIds,
      currentStage: payload.currentStage || payload.status || payload.pipelineStage || 'new',
      leadStatus: 'active',
      followupCycleActive: true,
    });

    const preferredCountries =
      payload.preferredCountries || (payload.interestedCountry ? [payload.interestedCountry] : []);
    const workflow = Array.isArray(preferredCountries) && preferredCountries[0]
      ? await CountryWorkflow.findOne({
        companyId: new mongoose.Types.ObjectId(req.companyId),
        country: preferredCountries[0],
        isActive: true,
      }).lean()
      : null;

    if (
      workflow?.followUpRules?.initialHours &&
      payload.autoCreateInitialFollowUp !== false
    ) {
      const policy = await resolvePolicy({
        companyId: req.companyId,
        branchId: lead.activeBranchId || lead.branchId || null,
        preferredCountries,
      });
      const scheduledAt = getNearestValidFollowUpSlot(
        new Date(Date.now() + Number(workflow.followUpRules.initialHours) * 60 * 60 * 1000),
        policy,
        { minDate: new Date() }
      );

      if (scheduledAt) {
        lead.followUps = lead.followUps || [];
        lead.followUps.push({
          scheduledAt,
          dueAt: scheduledAt,
          scheduledBy: req.user?._id || null,
          assignedTo: primaryAssigneeId || req.user?._id || null,
          branchId: lead.activeBranchId || lead.branchId || null,
          type: 'call',
          notes: 'Auto-created first follow-up from workflow rules.',
          status: 'pending',
          sourceStage: lead.currentStage || lead.pipelineStage || lead.status || 'new',
          counsellorName: req.user?.name || '',
        });
        syncLeadFollowUpCycle(lead);
        await lead.save();
      }
    }

    await populateLead(lead);

    return sendSuccess(res, 201, 'Lead created successfully', {
      lead: toPlain(lead),
      assignments: buildAssignments(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to create lead', error.message);
  }
};

exports.getLeadById = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    ).populate(LEAD_POPULATE);

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    await syncOverdueFollowUps(lead);
    const [stageJourney, followUpPolicy] = await Promise.all([
      buildLeadJourney(req.companyId, lead),
      resolvePolicy({
        companyId: req.companyId,
        branchId: lead.activeBranchId || lead.branchId || null,
        preferredCountries: lead.preferredCountries || [],
      }),
    ]);

    return sendSuccess(res, 200, 'Lead retrieved successfully', {
      lead: toPlain(lead),
      assignments: buildAssignments(lead),
      stageJourney,
      followUpPolicy,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch lead', error.message);
  }
};

exports.updateLead = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const payload = normalizeLeadNotesPayload(
      normalizeLeadNamePayload(sanitizeLeadPayload(req.body)),
      {
        createdBy: req.user?._id,
        includeInitialNote: false,
      }
    );
    const branchId = toObjectId(payload.activeBranchId || payload.branchId);
    const primaryAssigneeId = toObjectId(
      payload.primaryAssigneeId || payload.assignedCounsellor || payload.assignedTo || payload.counsellorId
    );

    Object.assign(lead, payload);

    if (branchId) {
      lead.branchId = branchId;
      lead.activeBranchId = branchId;
    }

    if (primaryAssigneeId) {
      lead.primaryAssigneeId = primaryAssigneeId;
      lead.assignedCounsellor = primaryAssigneeId;
      lead.assignedTo = primaryAssigneeId;
      lead.ownerUserId = lead.ownerUserId || primaryAssigneeId;
    }

    lead.assigneeIds = resolveLeadAssigneeIds(lead, {
      assigneeIds: payload.assigneeIds,
      primaryAssigneeId,
      assignedCounsellor: primaryAssigneeId,
      assignedTo: primaryAssigneeId,
    });

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Lead updated successfully', {
      lead: toPlain(lead),
      assignments: buildAssignments(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to update lead', error.message);
  }
};

exports.deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.deletedAt = new Date();
    await lead.save();

    return sendSuccess(res, 200, 'Lead deleted successfully');
  } catch (error) {
    return sendError(res, 400, 'Failed to delete lead', error.message);
  }
};

exports.assignCounsellor = async (req, res) => {
  try {
    const counsellorId = req.body.counsellorId || req.body.assignedCounsellor || req.body.primaryAssigneeId;
    const [lead, users] = await Promise.all([
      Lead.findOne(
        await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
      ),
      resolveAssignableUsers(req.companyId, [counsellorId]),
    ]);

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const counsellor = users[0];
    if (!counsellor) {
      return sendError(res, 404, 'Counsellor not found in your company');
    }

    lead.primaryAssigneeId = counsellor._id;
    lead.assignedCounsellor = counsellor._id;
    lead.assignedTo = counsellor._id;
    lead.assigneeIds = uniqIds([...(lead.assigneeIds || []), counsellor._id]);
    lead.assignmentHistory = lead.assignmentHistory || [];
    lead.assignmentHistory.push({
      counsellor: counsellor._id,
      assignedAt: new Date(),
      assignedBy: req.user?._id,
      reason: req.body.reason || '',
    });

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Counsellor assigned successfully', {
      lead: toPlain(lead),
      assignments: buildAssignments(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to assign counsellor', error.message);
  }
};

exports.getAssignments = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    ).populate(LEAD_POPULATE.slice(0, 6));

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    return sendSuccess(res, 200, 'Assignments retrieved successfully', {
      assignments: buildAssignments(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch assignments', error.message);
  }
};

exports.saveAssignments = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const requestedAssignments = Array.isArray(req.body.assignments)
      ? req.body.assignments.map((item) => item?.userId || item?._id || item)
      : [];
    const requestedAssigneeIds = uniqIds([
      ...requestedAssignments,
      ...(Array.isArray(req.body.assigneeIds) ? req.body.assigneeIds : []),
      req.body.primaryAssigneeId,
      req.body.counsellorId,
      req.body.assignedCounsellor,
    ]);

    const users = await resolveAssignableUsers(req.companyId, requestedAssigneeIds);
    if (!users.length) {
      return sendError(res, 400, 'At least one valid assignee is required');
    }

    const primaryUserId = uniqIds([
      req.body.primaryAssigneeId,
      req.body.counsellorId,
      req.body.assignedCounsellor,
      users[0]._id,
    ])[0];

    lead.assigneeIds = users.map((user) => user._id);
    lead.primaryAssigneeId = primaryUserId;
    lead.assignedCounsellor = primaryUserId;
    lead.assignedTo = primaryUserId;
    lead.ownerUserId = lead.ownerUserId || primaryUserId;

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Assignments saved successfully', {
      lead: toPlain(lead),
      assignments: buildAssignments(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to save assignments', error.message);
  }
};

exports.removeAssignment = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const assignmentId = toObjectIdString(req.params.assignmentId);
    lead.assigneeIds = (lead.assigneeIds || []).filter(
      (userId) => toObjectIdString(userId) !== assignmentId
    );

    if (toObjectIdString(lead.primaryAssigneeId) === assignmentId) {
      const nextAssignee = lead.assigneeIds[0] || null;
      lead.primaryAssigneeId = nextAssignee;
      lead.assignedCounsellor = nextAssignee;
      lead.assignedTo = nextAssignee;
    }

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Assignment removed successfully', {
      lead: toPlain(lead),
      assignments: buildAssignments(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to remove assignment', error.message);
  }
};

exports.updateStatus = async (req, res) => {
  try {
    if (!req.body.status) {
      return sendError(res, 400, 'Status is required');
    }

    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.status = String(req.body.status).trim().toLowerCase();
    lead.pipelineStage = lead.status;
    lead.currentStage = lead.status;

    if (['lost', 'rejected'].includes(lead.status)) {
      lead.leadStatus = lead.status === 'rejected' ? 'rejected' : 'closed';
      closeOpenFollowUps(lead, {
        outcomeType: lead.status,
        closingReason: String(req.body.reason || req.body.closingReason || '').trim(),
      });
    } else if (lead.status === 'enrolled') {
      lead.isConverted = true;
      lead.convertedToStudent = true;
      lead.convertedAt = lead.convertedAt || new Date();
      lead.leadStatus = 'converted';
      closeOpenFollowUps(lead, {
        outcomeType: 'converted_to_student',
        closingReason: 'Lead converted to student.',
      });
    } else {
      lead.followupCycleActive = true;
    }

    syncLeadFollowUpCycle(lead);

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Lead status updated successfully', {
      lead: toPlain(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to update lead status', error.message);
  }
};

exports.scheduleFollowUp = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'followups', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const scheduledAt = req.body.scheduledAt || req.body.date || req.body.nextFollowUpDate;
    if (!scheduledAt) {
      return sendError(res, 400, 'scheduledAt is required');
    }

    const workingSchedule = await resolveWorkingSchedule({
      companyId: req.companyId,
      branchId: lead.activeBranchId || lead.branchId || null,
    });
    const normalizedScheduledAt = mergeDateAndTime(scheduledAt, req.body.followUpTime);
    if (!normalizedScheduledAt) {
      return sendError(res, 400, 'A valid follow-up date and time is required.');
    }

    const isFutureSchedule = normalizedScheduledAt.getTime() > Date.now();
    const suggestedAt = isFutureSchedule
      ? getNearestValidFollowUpSlot(normalizedScheduledAt, workingSchedule, {
        minDate: new Date(),
      })
      : normalizedScheduledAt;
    if (isFutureSchedule && (!suggestedAt || normalizedScheduledAt.getTime() !== suggestedAt.getTime())) {
      return sendError(
        res,
        400,
        `Follow-up scheduling must stay within the configured working window.${suggestedAt ? ` Suggested next slot: ${suggestedAt.toISOString()}` : ''}`
      );
    }

    lead.followUps = lead.followUps || [];
    lead.followUps.push({
      scheduledAt: normalizedScheduledAt,
      dueAt: normalizedScheduledAt,
      scheduledBy: req.user?._id || null,
      assignedTo: lead.primaryAssigneeId || lead.assignedCounsellor || lead.assignedTo || req.user?._id || null,
      branchId: lead.activeBranchId || lead.branchId || null,
      type: req.body.type || req.body.followUpMethod || 'call',
      notes: req.body.notes || '',
      status: 'pending',
      sourceStage: lead.currentStage || lead.pipelineStage || lead.status || 'new',
      counsellorName: req.user?.name || '',
    });
    lead.followupCycleActive = true;
    syncLeadFollowUpCycle(lead);

    await lead.save();
    await populateLead(lead);

    const followUp = lead.followUps[lead.followUps.length - 1];

    return sendSuccess(res, 200, 'Follow-up scheduled successfully', {
      lead: toPlain(lead),
      followUp: toPlain(followUp),
      suggestion: suggestedAt,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to schedule follow-up', error.message);
  }
};

exports.getLeadFollowUps = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'followups', { _id: new mongoose.Types.ObjectId(req.params.id) })
    ).populate(LEAD_POPULATE);

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    await syncOverdueFollowUps(lead);

    const followUps = (lead.followUps || [])
      .slice()
      .sort((left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt))
      .map((followUp) => serializeFollowUp(lead, followUp));

    return sendSuccess(res, 200, 'Lead follow-ups retrieved successfully', { followUps });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch lead follow-ups', error.message);
  }
};

exports.getFollowUps = async (req, res) => {
  try {
    const { page = 1, limit = 20, status = '' } = req.query;
    const pageValue = Math.max(parseInt(page, 10) || 1, 1);
    const limitValue = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

    const leads = await Lead.find(
      mergeFiltersWithAnd(await buildLeadScope(req, 'followups'), {
        'followUps.0': { $exists: true },
      })
    ).populate(LEAD_POPULATE);

    const rows = [];
    for (const lead of leads) {
      await syncOverdueFollowUps(lead);
      for (const followUp of lead.followUps || []) {
        if (status && followUp.status !== status) {
          continue;
        }
        rows.push(serializeFollowUp(lead, followUp));
      }
    }

    rows.sort((left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt));

    const start = (pageValue - 1) * limitValue;
    const followUps = rows.slice(start, start + limitValue);

    return sendSuccess(res, 200, 'Follow-ups retrieved successfully', {
      followUps,
      total: rows.length,
      totalPages: Math.ceil(rows.length / limitValue) || 1,
      currentPage: pageValue,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch follow-ups', error.message);
  }
};

exports.getFollowUpDashboardSummary = async (req, res) => {
  try {
    const leads = await Lead.find(
      mergeFiltersWithAnd(await buildLeadScope(req, 'dashboards'), {
        'followUps.0': { $exists: true },
      })
    ).populate(LEAD_POPULATE.slice(0, 6));

    const counts = {
      total: 0,
      pending: 0,
      overdue: 0,
      completed: 0,
      cancelled: 0,
      dueToday: 0,
      upcoming: 0,
    };
    const now = new Date();
    const startOfTomorrow = new Date(now);
    startOfTomorrow.setHours(24, 0, 0, 0);

    for (const lead of leads) {
      await syncOverdueFollowUps(lead, now);
      for (const followUp of lead.followUps || []) {
        counts.total += 1;
        counts[followUp.status] = (counts[followUp.status] || 0) + 1;

        const scheduledAt = followUp.scheduledAt ? new Date(followUp.scheduledAt) : null;
        if (!scheduledAt) {
          continue;
        }

        if (['pending', 'overdue'].includes(followUp.status) && scheduledAt <= startOfTomorrow) {
          counts.dueToday += 1;
        }

        if (followUp.status === 'pending' && scheduledAt > now) {
          counts.upcoming += 1;
        }
      }
    }

    return sendSuccess(res, 200, 'Follow-up summary retrieved successfully', { counts });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch follow-up summary', error.message);
  }
};

exports.getDueFollowUps = async (req, res) => {
  try {
    const leads = await Lead.find(
      mergeFiltersWithAnd(await buildLeadScope(req, 'followups'), {
        'followUps.0': { $exists: true },
      })
    ).populate(LEAD_POPULATE);

    const now = new Date();
    const due = [];
    const overdue = [];
    const upcoming = [];

    for (const lead of leads) {
      await syncOverdueFollowUps(lead, now);
      for (const followUp of lead.followUps || []) {
        const row = serializeFollowUp(lead, followUp);
        const scheduledAt = row.scheduledAt ? new Date(row.scheduledAt) : null;
        if (!scheduledAt) {
          continue;
        }

        if (['pending', 'overdue'].includes(row.status) && scheduledAt <= now) {
          due.push(row);
        } else if (row.status === 'pending') {
          upcoming.push(row);
        }

        if (row.status === 'overdue') {
          overdue.push(row);
        }
      }
    }

    const bySchedule = (left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt);
    due.sort(bySchedule);
    overdue.sort(bySchedule);
    upcoming.sort(bySchedule);

    return sendSuccess(res, 200, 'Due follow-ups retrieved successfully', {
      due,
      overdue,
      upcoming,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch due follow-ups', error.message);
  }
};

exports.completeFollowUp = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'followups', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const followUp = lead.followUps.id(req.params.followUpId);
    if (!followUp) {
      return sendError(res, 404, 'Follow-up not found');
    }

    const completionNotes = req.body.notes || req.body.completionNotes || '';
    if (!String(completionNotes).trim()) {
      return sendError(res, 400, 'Notes are required before completing a follow-up.');
    }

    const completionDate = new Date();
    const normalizedOutcome = normalizeOutcomeType(req.body.outcomeType || followUp.outcomeType);
    const isTerminalOutcome = !requiresNextFollowUp(normalizedOutcome);
    const closingReason = String(req.body.closingReason || completionNotes || '').trim();
    const { scheduledAt: nextScheduledAt } = await validateNextFollowUpSchedule({
      companyId: req.companyId,
      branchId: lead.activeBranchId || lead.branchId || null,
      preferredCountries: lead.preferredCountries || [],
      outcomeType: normalizedOutcome,
      nextFollowUpDate: req.body.nextFollowUpDate,
      followUpTime: req.body.followUpTime,
      referenceDate: completionDate,
    });

    followUp.status = 'completed';
    followUp.completedAt = completionDate;
    followUp.completedBy = req.user?._id || null;
    followUp.completionNotes = completionNotes;
    followUp.outcomeType = normalizedOutcome || followUp.outcomeType;
    followUp.completionMethod = req.body.followUpMethod || req.body.completionMethod || followUp.type;
    followUp.followUpTime = req.body.followUpTime || followUp.followUpTime || '';
    followUp.nextFollowUpDate = nextScheduledAt || null;
    followUp.closingReason = closingReason || followUp.closingReason || '';
    lead.lastContactedAt = completionDate;

    if (nextScheduledAt) {
      const nextFollowUp = {
        scheduledAt: nextScheduledAt,
        dueAt: nextScheduledAt,
        scheduledBy: req.user?._id || null,
        assignedTo:
          lead.primaryAssigneeId || lead.assignedCounsellor || lead.assignedTo || req.user?._id || null,
        branchId: lead.activeBranchId || lead.branchId || null,
        type: req.body.followUpMethod || followUp.type || 'call',
        notes: req.body.nextFollowUpNotes || req.body.notes || '',
        status: 'pending',
        sourceStage: lead.currentStage || lead.pipelineStage || lead.status || 'new',
        counsellorName: req.user?.name || '',
      };
      lead.followUps.push({
        ...nextFollowUp,
      });
      followUp.nextFollowUpId = lead.followUps[lead.followUps.length - 1]?._id || null;
      lead.followupCycleActive = true;
    } else if (isTerminalOutcome) {
      applyTerminalOutcomeToLead(lead, normalizedOutcome, closingReason);
      closeOpenFollowUps(lead, {
        outcomeType: normalizedOutcome,
        closingReason,
        exceptFollowUpId: followUp._id,
      });
    } else {
      lead.followupCycleActive = false;
    }

    syncLeadFollowUpCycle(lead);

    await lead.save();
    await populateLead(lead);

    if (nextScheduledAt && followUp.assignedTo) {
      await createNotification({
        companyId: req.companyId,
        branchId: lead.activeBranchId || lead.branchId || null,
        userId: followUp.assignedTo,
        type: 'reminder',
        title: 'Next lead follow-up scheduled',
        message: `${formatLeadName(lead)} needs the next follow-up on ${new Date(nextScheduledAt).toLocaleString()}.`,
        entityType: 'lead',
        entityId: lead._id,
        link: `/tenant/leads/${lead._id}`,
        metadata: {
          followUpId: followUp._id,
          nextFollowUpAt: nextScheduledAt,
          outcomeType: normalizedOutcome,
        },
      });
    }

    return sendSuccess(res, 200, 'Follow-up completed successfully', {
      lead: toPlain(lead),
      followUp: toPlain(lead.followUps.id(req.params.followUpId)),
    });
  } catch (error) {
    return sendError(
      res,
      400,
      error.message || 'Failed to complete follow-up',
      error.message
    );
  }
};

exports.triggerReminderSweep = async (req, res) => {
  try {
    const result = await runReminderSweep();
    return sendSuccess(res, 200, 'Reminder sweep completed successfully', result);
  } catch (error) {
    return sendError(res, 500, 'Failed to run reminder sweep', error.message);
  }
};

exports.addNote = async (req, res) => {
  try {
    if (!req.body.content) {
      return sendError(res, 400, 'Note content is required');
    }

    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.notes = lead.notes || [];
    lead.notes.push({
      content: req.body.content,
      createdBy: req.user?._id || null,
      createdAt: new Date(),
    });
    lead.activities = lead.activities || [];
    lead.activities.push({
      type: 'note_added',
      description: 'Note added to lead',
      performedBy: req.user?._id || null,
      metadata: {
        note: req.body.content,
      },
    });

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Note added successfully', {
      lead: toPlain(lead),
      note: toPlain(lead.notes[lead.notes.length - 1]),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to add note', error.message);
  }
};

exports.getActivities = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    ).select('activities');

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    return sendSuccess(res, 200, 'Activities retrieved successfully', {
      activities: lead.activities || [],
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to fetch activities', error.message);
  }
};

exports.lockOwnership = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.ownershipLocked = true;
    lead.ownershipLockedBy = req.user?._id || null;
    lead.ownershipLockedAt = new Date();
    lead.ownershipLockReason = req.body.reason || '';

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Lead ownership locked successfully', {
      lead: toPlain(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to lock ownership', error.message);
  }
};

exports.unlockOwnership = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'leads', { _id: new mongoose.Types.ObjectId(req.params.id) })
    );

    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    lead.ownershipLocked = false;
    lead.ownershipLockedBy = null;
    lead.ownershipLockedAt = null;
    lead.ownershipLockReason = '';

    await lead.save();
    await populateLead(lead);

    return sendSuccess(res, 200, 'Lead ownership unlocked successfully', {
      lead: toPlain(lead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to unlock ownership', error.message);
  }
};

exports.getTransferHistory = async (req, res) => {
  try {
    const lead = await Lead.findOne(
      await buildLeadScope(req, 'transfers', { _id: new mongoose.Types.ObjectId(req.params.id) })
    ).select('transferHistory');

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

exports.convertToStudent = refactoredLeadController.convertToStudent;
exports.recalculateScore = refactoredLeadController.recalculateScore;
