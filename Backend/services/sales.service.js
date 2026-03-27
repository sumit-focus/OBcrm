const mongoose = require('mongoose');
const SalesPipelineConfig = require('../models/SalesPipelineConfig');
const SalesActivity = require('../models/SalesActivity');
const SalesTask = require('../models/SalesTask');
const SalesAccount = require('../models/SalesAccount');
const SalesProposal = require('../models/SalesProposal');
const { createNotification } = require('./notification.service');
const {
  formatSlotHint,
  getNearestValidFollowUpSlot,
  isWithinWorkingWindow,
  mergeDateAndTime,
  normalizeScheduleConfig,
  normalizeWorkingDays,
} = require('./workingSchedule.service');
const { buildScopedClause, mergeFiltersWithAnd, getResolvedRoleKey } = require('./accessControl.service');

const DEFAULT_SALES_STAGES = [
  {
    key: 'new_lead',
    name: 'New Lead',
    order: 0,
    probability: 10,
    description: 'Fresh inbound or manually created SaaS prospect.',
    requireNotesOnEntry: false,
    autoTaskType: 'followup',
    autoTaskOffsetHours: 24,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'medium',
  },
  {
    key: 'contacted',
    name: 'Contacted',
    order: 1,
    probability: 20,
    description: 'Initial outreach is complete and qualification is underway.',
    requireNotesOnEntry: true,
    autoTaskType: 'followup',
    autoTaskOffsetHours: 48,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'medium',
  },
  {
    key: 'qualified',
    name: 'Qualified',
    order: 2,
    probability: 35,
    description: 'The consultancy fits ICP, budget, and rollout readiness.',
    requireNotesOnEntry: true,
    autoTaskType: 'demo',
    autoTaskOffsetHours: 48,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'high',
  },
  {
    key: 'demo_scheduled',
    name: 'Demo Scheduled',
    order: 3,
    probability: 50,
    description: 'Product demo is booked and prep work is in flight.',
    requireNotesOnEntry: false,
    autoTaskType: 'demo',
    autoTaskOffsetHours: 24,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'high',
  },
  {
    key: 'demo_completed',
    name: 'Demo Completed',
    order: 4,
    probability: 60,
    description: 'The prospect has seen the product and needs proposal follow-through.',
    requireNotesOnEntry: true,
    autoTaskType: 'proposal',
    autoTaskOffsetHours: 24,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'high',
  },
  {
    key: 'proposal_sent',
    name: 'Proposal Sent',
    order: 5,
    probability: 75,
    description: 'Commercial proposal is sent and awaiting review.',
    requireNotesOnEntry: true,
    autoTaskType: 'followup',
    autoTaskOffsetHours: 72,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'high',
  },
  {
    key: 'negotiation',
    name: 'Negotiation',
    order: 6,
    probability: 85,
    description: 'Commercial terms are under active discussion.',
    requireNotesOnEntry: true,
    autoTaskType: 'followup',
    autoTaskOffsetHours: 48,
    requireNextFollowUp: true,
    terminalType: 'active',
    defaultPriority: 'urgent',
  },
  {
    key: 'won',
    name: 'Won',
    order: 7,
    probability: 100,
    description: 'Deal is won and handoff to onboarding is required.',
    requireNotesOnEntry: true,
    autoTaskType: 'onboarding',
    autoTaskOffsetHours: 24,
    requireNextFollowUp: false,
    terminalType: 'won',
    defaultPriority: 'high',
  },
  {
    key: 'onboarding',
    name: 'Onboarding',
    order: 8,
    probability: 100,
    description: 'Tenant creation and go-live setup are in progress.',
    requireNotesOnEntry: false,
    autoTaskType: 'onboarding',
    autoTaskOffsetHours: 24,
    requireNextFollowUp: false,
    terminalType: 'onboarding',
    defaultPriority: 'high',
  },
  {
    key: 'lost',
    name: 'Lost',
    order: 9,
    probability: 0,
    description: 'Opportunity was lost and should capture a lost reason.',
    requireNotesOnEntry: true,
    autoTaskType: '',
    autoTaskOffsetHours: 0,
    requireNextFollowUp: false,
    terminalType: 'lost',
    defaultPriority: 'low',
  },
];

const DEFAULT_AUTOMATION_RULES = [
  {
    key: 'new_lead_assignment',
    name: 'Assign and follow up on new lead',
    triggerEvent: 'lead.created',
    taskType: 'followup',
    offsetDays: 1,
    markAtRiskAfterDays: 3,
    requireLostReason: false,
    notifyRoleKeys: ['sales_manager'],
    isActive: true,
  },
  {
    key: 'demo_completed_proposal_task',
    name: 'Create proposal task after demo completion',
    triggerEvent: 'demo.completed',
    taskType: 'proposal',
    offsetDays: 1,
    markAtRiskAfterDays: 2,
    requireLostReason: false,
    notifyRoleKeys: ['sales_manager'],
    isActive: true,
  },
  {
    key: 'proposal_sent_followup',
    name: 'Require proposal follow-up',
    triggerEvent: 'proposal.sent',
    taskType: 'followup',
    offsetDays: 3,
    markAtRiskAfterDays: 5,
    requireLostReason: false,
    notifyRoleKeys: ['sales_manager'],
    isActive: true,
  },
  {
    key: 'lost_reason_required',
    name: 'Require lost reason on lost deals',
    triggerEvent: 'lead.lost',
    taskType: '',
    offsetDays: 0,
    markAtRiskAfterDays: 0,
    requireLostReason: true,
    notifyRoleKeys: ['sales_manager'],
    isActive: true,
  },
  {
    key: 'won_handoff',
    name: 'Notify onboarding on won deals',
    triggerEvent: 'lead.won',
    taskType: 'onboarding',
    offsetDays: 1,
    markAtRiskAfterDays: 2,
    requireLostReason: false,
    notifyRoleKeys: ['onboarding_manager', 'account_manager'],
    isActive: true,
  },
];

const SALES_ROLE_KEYS = ['sales_manager', 'sales_rep', 'onboarding_manager', 'account_manager'];

const normalizeString = (value, fallback = '') => String(value || fallback).trim();
const normalizeLower = (value, fallback = '') => normalizeString(value, fallback).toLowerCase();
const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const uniqueStrings = (values = []) =>
  Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => normalizeString(value))
        .filter(Boolean)
    )
  );

const toObjectId = (value) =>
  value && mongoose.Types.ObjectId.isValid(value) ? new mongoose.Types.ObjectId(value) : null;

const normalizeStageKey = (value) =>
  normalizeLower(value || 'new_lead')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'new_lead';

const getDefaultSalesConfigPayload = () => ({
  workingDays: [1, 2, 3, 4, 5],
  startHour: '09:00',
  endHour: '18:00',
  slotInterval: 30,
  timezone: 'UTC',
  reminderLeadMinutes: 60,
  reminderFrequencyMinutes: 180,
  escalationAfterMinutes: 1440,
  escalationUserIds: [],
  mandatoryNextFollowUp: true,
  defaultProposalValidityDays: 14,
  allowDiscounts: true,
  stages: DEFAULT_SALES_STAGES,
  automationRules: DEFAULT_AUTOMATION_RULES,
  defaultPlanOptions: ['starter', 'growth', 'enterprise'],
  metadata: {},
});

const normalizeStage = (stage = {}, index = 0) => ({
  key: normalizeStageKey(stage.key || stage.name || `stage_${index + 1}`),
  name: normalizeString(stage.name || stage.key || `Stage ${index + 1}`),
  order: Number.isFinite(Number(stage.order)) ? Number(stage.order) : index,
  probability: Math.max(0, Math.min(100, normalizeNumber(stage.probability, 0))),
  description: normalizeString(stage.description),
  requireNotesOnEntry: stage.requireNotesOnEntry === true,
  autoTaskType: normalizeLower(stage.autoTaskType),
  autoTaskOffsetHours: Math.max(0, normalizeNumber(stage.autoTaskOffsetHours, 0)),
  autoEmailTemplateKey: normalizeString(stage.autoEmailTemplateKey),
  requireNextFollowUp: stage.requireNextFollowUp === true,
  terminalType: ['active', 'won', 'lost', 'onboarding'].includes(stage.terminalType)
    ? stage.terminalType
    : 'active',
  defaultPriority: ['low', 'medium', 'high', 'urgent'].includes(stage.defaultPriority)
    ? stage.defaultPriority
    : 'medium',
});

const normalizeAutomationRule = (rule = {}, index = 0) => ({
  key: normalizeStageKey(rule.key || rule.name || `rule_${index + 1}`),
  name: normalizeString(rule.name || rule.key || `Rule ${index + 1}`),
  triggerEvent: normalizeLower(rule.triggerEvent),
  taskType: normalizeLower(rule.taskType),
  offsetDays: Math.max(0, normalizeNumber(rule.offsetDays, 0)),
  markAtRiskAfterDays: Math.max(0, normalizeNumber(rule.markAtRiskAfterDays, 0)),
  requireLostReason: rule.requireLostReason === true,
  notifyRoleKeys: uniqueStrings(rule.notifyRoleKeys || []),
  isActive: rule.isActive !== false,
});

const sanitizeSalesConfigPayload = (payload = {}, currentConfig = null) => {
  const fallback = currentConfig?.toObject ? currentConfig.toObject() : currentConfig || {};
  const base = {
    ...getDefaultSalesConfigPayload(),
    ...fallback,
  };

  return {
    workingDays: normalizeWorkingDays(
      Array.isArray(payload.workingDays) ? payload.workingDays : base.workingDays
    ),
    startHour: normalizeString(payload.startHour || base.startHour || '09:00'),
    endHour: normalizeString(payload.endHour || base.endHour || '18:00'),
    slotInterval: Math.max(5, normalizeNumber(payload.slotInterval, base.slotInterval || 30)),
    timezone: normalizeString(payload.timezone || base.timezone || 'UTC'),
    reminderLeadMinutes: Math.max(
      0,
      normalizeNumber(payload.reminderLeadMinutes, base.reminderLeadMinutes || 60)
    ),
    reminderFrequencyMinutes: Math.max(
      15,
      normalizeNumber(payload.reminderFrequencyMinutes, base.reminderFrequencyMinutes || 180)
    ),
    escalationAfterMinutes: Math.max(
      0,
      normalizeNumber(payload.escalationAfterMinutes, base.escalationAfterMinutes || 1440)
    ),
    escalationUserIds: uniqueStrings(payload.escalationUserIds || base.escalationUserIds || []),
    mandatoryNextFollowUp:
      typeof payload.mandatoryNextFollowUp === 'boolean'
        ? payload.mandatoryNextFollowUp
        : base.mandatoryNextFollowUp !== false,
    defaultProposalValidityDays: Math.max(
      1,
      normalizeNumber(
        payload.defaultProposalValidityDays,
        base.defaultProposalValidityDays || 14
      )
    ),
    allowDiscounts:
      typeof payload.allowDiscounts === 'boolean'
        ? payload.allowDiscounts
        : base.allowDiscounts !== false,
    stages: (Array.isArray(payload.stages) ? payload.stages : base.stages || [])
      .map((stage, index) => normalizeStage(stage, index))
      .sort((left, right) => left.order - right.order),
    automationRules: (Array.isArray(payload.automationRules)
      ? payload.automationRules
      : base.automationRules || []
    ).map((rule, index) => normalizeAutomationRule(rule, index)),
    defaultPlanOptions: uniqueStrings(payload.defaultPlanOptions || base.defaultPlanOptions || []),
    metadata:
      payload.metadata && typeof payload.metadata === 'object'
        ? payload.metadata
        : base.metadata || {},
  };
};

const ensureSalesConfig = async (companyId) => {
  const config = await SalesPipelineConfig.findOneAndUpdate(
    { companyId },
    {
      $setOnInsert: {
        companyId,
        ...getDefaultSalesConfigPayload(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (!Array.isArray(config.stages) || !config.stages.length) {
    config.stages = DEFAULT_SALES_STAGES;
  }
  if (!Array.isArray(config.automationRules) || !config.automationRules.length) {
    config.automationRules = DEFAULT_AUTOMATION_RULES;
  }
  return config;
};

const getStageConfig = (config, stageKey) => {
  const normalizedStage = normalizeStageKey(stageKey);
  return (config?.stages || []).find((stage) => stage.key === normalizedStage) || null;
};

const buildSalesScopeFilter = async (req, extraFilter = {}) => {
  const scopedClause = await buildScopedClause(req.user, 'sales', {
    branchField: null,
    assigneeFields: ['assignedTo'],
    creatorFields: ['createdBy'],
    ownerFields: ['ownerUserId'],
    allowTenantFallback: false,
  });

  return mergeFiltersWithAnd(
    { companyId: req.companyId },
    scopedClause,
    extraFilter
  );
};

const createSalesActivity = async ({
  companyId,
  salesLeadId,
  createdBy,
  type = 'note',
  title,
  description = '',
  outcome = '',
  dueAt = null,
  completedAt = null,
  metadata = {},
}) =>
  SalesActivity.create({
    companyId,
    salesLeadId,
    createdBy: createdBy || null,
    type,
    title,
    description,
    outcome,
    dueAt,
    completedAt,
    metadata,
  });

const createSalesTask = async ({
  companyId,
  salesLeadId,
  assignedTo,
  type = 'followup',
  title,
  description = '',
  dueAt = null,
  priority = 'medium',
  sourceStage = '',
  sourceActivityId = null,
  metadata = {},
}) =>
  SalesTask.create({
    companyId,
    salesLeadId,
    assignedTo,
    type,
    title,
    description,
    dueAt,
    priority,
    sourceStage,
    sourceActivityId,
    metadata,
  });

const cancelOpenFollowUpTasks = async (companyId, salesLeadId, completionNote = '') =>
  SalesTask.updateMany(
    {
      companyId,
      salesLeadId,
      type: 'followup',
      status: { $in: ['open', 'overdue'] },
    },
    {
      $set: {
        status: 'cancelled',
        completionNote,
        completedAt: new Date(),
      },
    }
  );

const buildFollowUpSchedule = (config) =>
  normalizeScheduleConfig({
    workingDays: config?.workingDays || [],
    startHour: config?.startHour || '09:00',
    endHour: config?.endHour || '18:00',
    slotInterval: config?.slotInterval || 30,
    timezone: config?.timezone || 'UTC',
    reminderLeadMinutes: config?.reminderLeadMinutes || 60,
    reminderFrequencyMinutes: config?.reminderFrequencyMinutes || 180,
    escalationAfterMinutes: config?.escalationAfterMinutes || 1440,
    escalationUserIds: config?.escalationUserIds || [],
    mandatoryNextFollowUp: config?.mandatoryNextFollowUp !== false,
  });

const resolveWorkingSlot = (dateValue, timeValue, config, { minDate = null } = {}) => {
  const candidate = mergeDateAndTime(dateValue, timeValue);
  if (!candidate) {
    return {
      isValid: false,
      suggestedAt: null,
      message: 'A valid date and time are required.',
    };
  }

  const schedule = buildFollowUpSchedule(config);
  if (isWithinWorkingWindow(candidate, schedule)) {
    if (minDate instanceof Date && candidate.getTime() <= minDate.getTime()) {
      const suggestedAt = getNearestValidFollowUpSlot(candidate, schedule, { minDate });
      return {
        isValid: false,
        suggestedAt,
        message: `Follow-up must be after ${minDate.toISOString()}. Suggested slot: ${formatSlotHint(
          suggestedAt
        )}`,
      };
    }

    return {
      isValid: true,
      scheduledAt: candidate,
      suggestedAt: candidate,
      message: '',
    };
  }

  const suggestedAt = getNearestValidFollowUpSlot(candidate, schedule, { minDate });
  return {
    isValid: false,
    suggestedAt,
    message: `Selected time is outside sales working hours. Suggested slot: ${formatSlotHint(
      suggestedAt
    )}`,
  };
};

const generateProposalNumber = async (companyId) => {
  const prefix = `PROP-${new Date().getFullYear()}`;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `${prefix}-${String(Date.now()).slice(-6)}-${attempt}`;
    const existing = await SalesProposal.findOne({ companyId, proposalNumber: candidate })
      .select('_id')
      .lean();
    if (!existing) {
      return candidate;
    }
  }
  throw new Error('Failed to generate a unique proposal number');
};

const calculateProposalTotals = (payload = {}) => {
  const subtotal = Math.max(0, normalizeNumber(payload.subtotal || payload.proposalValue, 0));
  const onboardingFee = Math.max(0, normalizeNumber(payload.onboardingFee, 0));
  const setupFee = Math.max(0, normalizeNumber(payload.setupFee, 0));
  const discountType = ['flat', 'percent'].includes(payload.discountType)
    ? payload.discountType
    : 'none';
  const discountValue = Math.max(0, normalizeNumber(payload.discountValue, 0));
  const computedDiscount =
    discountType === 'percent'
      ? (subtotal * Math.min(discountValue, 100)) / 100
      : discountType === 'flat'
        ? discountValue
        : 0;

  return {
    subtotal,
    onboardingFee,
    setupFee,
    discountType,
    discountValue,
    totalValue: Math.max(0, subtotal + onboardingFee + setupFee - computedDiscount),
  };
};

const createOrUpdateSalesAccount = async ({
  companyId,
  salesLead,
  opportunity = null,
  proposal = null,
  actorUserId = null,
  onboardingManagerId = null,
  accountManagerId = null,
  createInitialInvoice = true,
}) => {
  const account = await SalesAccount.findOneAndUpdate(
    { companyId, salesLeadId: salesLead._id },
    {
      $set: {
        plan: proposal?.planKey || salesLead.desiredPlan || '',
        contractStart: new Date(),
        billingStatus: createInitialInvoice ? 'invoice_pending' : 'pending_setup',
        onboardingStatus: 'pending',
        accountManagerId: accountManagerId || null,
        onboardingManagerId: onboardingManagerId || null,
        proposalId: proposal?._id || null,
        opportunityId: opportunity?._id || null,
        selectedModules: proposal?.modules || opportunity?.selectedModules || [],
        contractValue:
          Number(proposal?.totalValue || 0) || Number(opportunity?.proposalValue || 0) || 0,
        createInitialInvoice,
        onboardingPayload: {
          consultancy: {
            name: salesLead.companyName,
            email: salesLead.email,
            country: salesLead.country,
            currency: proposal?.currency || opportunity?.currency || 'USD',
            description: salesLead.notes,
          },
          adminUser: {
            name: salesLead.contactPerson,
            email: salesLead.email,
            phone: salesLead.phone,
          },
          plan: {
            key: proposal?.planKey || salesLead.desiredPlan || '',
            billingCycle: 'monthly',
            status: 'active',
          },
          onboardingProfile: {
            businessModel: salesLead.consultancyType,
            teamSize: salesLead.teamSize,
            targetDestinationCountries: (salesLead.targetCountriesServed || []).join(', '),
          },
        },
        convertedAt: new Date(),
        updatedBy: actorUserId || null,
      },
      $setOnInsert: {
        companyId,
        salesLeadId: salesLead._id,
        createdBy: actorUserId || null,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return account;
};

const findUsersByPlatformRole = async (companyId, roleKeys = []) => {
  const User = require('../models/User');
  const normalizedRoleKeys = uniqueStrings(roleKeys);
  if (!normalizedRoleKeys.length) {
    return [];
  }

  const users = await User.find({
    companyId,
    role: 'super_admin_manager',
    isActive: true,
    primaryRoleKey: { $in: normalizedRoleKeys },
  })
    .select('_id name email primaryRoleKey role')
    .lean();

  return users;
};

const notifyUsers = async ({
  companyId,
  userIds = [],
  title,
  message,
  entityType,
  entityId,
  link,
  metadata = {},
}) =>
  Promise.all(
    uniqueStrings(userIds).map((userId) =>
      createNotification({
        companyId,
        userId,
        type: 'sales',
        title,
        message,
        entityType,
        entityId,
        link,
        metadata,
      })
    )
  );

const syncTaskStatuses = async (companyId) => {
  await SalesTask.updateMany(
    {
      companyId,
      status: 'open',
      dueAt: { $lt: new Date() },
    },
    {
      $set: {
        status: 'overdue',
      },
    }
  );
};

const runSalesReminderSweep = async (companyId) => {
  const config = await ensureSalesConfig(companyId);
  await syncTaskStatuses(companyId);

  const tasks = await SalesTask.find({
    companyId,
    status: { $in: ['open', 'overdue'] },
    dueAt: { $ne: null },
  }).lean();

  const now = Date.now();
  const reminderLeadMs = Number(config.reminderLeadMinutes || 60) * 60 * 1000;
  const reminderFrequencyMs = Number(config.reminderFrequencyMinutes || 180) * 60 * 1000;
  const escalationAfterMs = Number(config.escalationAfterMinutes || 1440) * 60 * 1000;
  const escalationUsers = uniqueStrings(config.escalationUserIds || []);

  let dueSoonCount = 0;
  let overdueCount = 0;
  let escalatedCount = 0;

  for (const task of tasks) {
    const dueAt = new Date(task.dueAt).getTime();
    if (!Number.isFinite(dueAt)) {
      continue;
    }

    const metadata = task.metadata || {};
    const reminderSentAt = metadata.reminderSentAt ? new Date(metadata.reminderSentAt).getTime() : 0;
    const overdueReminderSentAt = metadata.overdueReminderSentAt
      ? new Date(metadata.overdueReminderSentAt).getTime()
      : 0;
    const escalatedAt = metadata.escalatedAt ? new Date(metadata.escalatedAt).getTime() : 0;
    const isOverdue = dueAt < now;

    if (!isOverdue && dueAt - now <= reminderLeadMs && now - reminderSentAt > reminderLeadMs) {
      await createNotification({
        companyId,
        userId: task.assignedTo,
        type: 'sales',
        title: 'Upcoming sales follow-up',
        message: `${task.title} is due at ${new Date(task.dueAt).toLocaleString()}.`,
        entityType: 'sales_task',
        entityId: task._id,
        link: `/platform/sales/leads/${task.salesLeadId}`,
      });
      dueSoonCount += 1;
      await SalesTask.updateOne(
        { _id: task._id },
        { $set: { 'metadata.reminderSentAt': new Date() } }
      );
    }

    if (isOverdue && now - overdueReminderSentAt > reminderFrequencyMs) {
      await createNotification({
        companyId,
        userId: task.assignedTo,
        type: 'sales',
        title: 'Overdue sales task',
        message: `${task.title} is overdue and needs immediate action.`,
        entityType: 'sales_task',
        entityId: task._id,
        link: `/platform/sales/leads/${task.salesLeadId}`,
      });
      overdueCount += 1;
      await SalesTask.updateOne(
        { _id: task._id },
        { $set: { 'metadata.overdueReminderSentAt': new Date() } }
      );
    }

    if (isOverdue && now - dueAt >= escalationAfterMs && now - escalatedAt > escalationAfterMs) {
      if (escalationUsers.length) {
        await notifyUsers({
          companyId,
          userIds: escalationUsers,
          title: 'Escalated sales follow-up',
          message: `${task.title} has breached the configured sales SLA.`,
          entityType: 'sales_task',
          entityId: task._id,
          link: `/platform/sales/leads/${task.salesLeadId}`,
          metadata: { taskId: task._id },
        });
      }
      escalatedCount += 1;
      await SalesTask.updateOne(
        { _id: task._id },
        { $set: { 'metadata.escalatedAt': new Date() } }
      );
    }
  }

  return {
    dueSoonCount,
    overdueCount,
    escalatedCount,
  };
};

const applyStageAutomation = async ({
  companyId,
  config,
  salesLead,
  stageKey,
  actorUserId,
}) => {
  const stage = getStageConfig(config, stageKey);
  if (!stage || !stage.autoTaskType || !salesLead.assignedTo) {
    return null;
  }

  const dueAt =
    stage.autoTaskOffsetHours > 0
      ? new Date(Date.now() + stage.autoTaskOffsetHours * 60 * 60 * 1000)
      : null;

  return createSalesTask({
    companyId,
    salesLeadId: salesLead._id,
    assignedTo: salesLead.assignedTo,
    type: stage.autoTaskType,
    title: `${stage.name} action for ${salesLead.companyName}`,
    description: stage.description,
    dueAt,
    priority: stage.defaultPriority || salesLead.priority || 'medium',
    sourceStage: stage.key,
    metadata: {
      autoCreated: true,
      actorUserId,
    },
  });
};

const syncLeadActivitySnapshot = async (salesLead, { type, at = new Date() }) => {
  salesLead.lastActivityAt = at;
  salesLead.lastActivityType = type;
  await salesLead.save();
};

const getPrimaryOpenFollowUpTask = async (companyId, salesLeadId) =>
  SalesTask.findOne({
    companyId,
    salesLeadId,
    type: 'followup',
    status: { $in: ['open', 'overdue'] },
  })
    .sort({ dueAt: 1, createdAt: 1 });

module.exports = {
  DEFAULT_AUTOMATION_RULES,
  DEFAULT_SALES_STAGES,
  SALES_ROLE_KEYS,
  applyStageAutomation,
  buildSalesScopeFilter,
  calculateProposalTotals,
  cancelOpenFollowUpTasks,
  createOrUpdateSalesAccount,
  createSalesActivity,
  createSalesTask,
  ensureSalesConfig,
  findUsersByPlatformRole,
  generateProposalNumber,
  getDefaultSalesConfigPayload,
  getPrimaryOpenFollowUpTask,
  getResolvedRoleKey,
  getStageConfig,
  normalizeStageKey,
  notifyUsers,
  resolveWorkingSlot,
  runSalesReminderSweep,
  sanitizeSalesConfigPayload,
  syncLeadActivitySnapshot,
  toObjectId,
};
