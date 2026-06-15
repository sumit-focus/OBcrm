const mongoose = require('mongoose');
const SalesLead = require('../models/SalesLead');
const SalesActivity = require('../models/SalesActivity');
const SalesOpportunity = require('../models/SalesOpportunity');
const SalesTask = require('../models/SalesTask');
const DemoBooking = require('../models/DemoBooking');
const SalesProposal = require('../models/SalesProposal');
const SalesAccount = require('../models/SalesAccount');
const SalesLookupView = require('../models/SalesLookupView');
const Company = require('../models/Company');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { createNotification } = require('../services/notification.service');
const {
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
  getStageConfig,
  normalizeStageKey,
  notifyUsers,
  resolveWorkingSlot,
  runSalesReminderSweep,
  sanitizeSalesConfigPayload,
  syncLeadActivitySnapshot,
  toObjectId,
} = require('../services/sales.service');
const { createTenantBillingInvoice } = require('../services/tenantBilling.service');

const DEFAULT_LOOKUP_LIMIT = 25;

const normalizeString = (value, fallback = '') => String(value || fallback).trim();
const normalizeLower = (value, fallback = '') => normalizeString(value || fallback).toLowerCase();
const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const normalizeDate = (value) => {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
const uniqueStrings = (values = []) =>
  Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => normalizeString(value))
        .filter(Boolean)
    )
  );

const parsePagination = (query = {}) => {
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(Math.max(1, Number(query.limit || DEFAULT_LOOKUP_LIMIT)), 100);
  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const serializeUserLite = (user) =>
  user
    ? {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      primaryRoleKey: user.primaryRoleKey || user.role,
    }
    : null;

const mapLeadRecord = (lead, extras = {}) => ({
  id: lead._id,
  companyName: lead.companyName,
  contactPerson: lead.contactPerson,
  email: lead.email,
  phone: lead.phone,
  country: lead.country,
  city: lead.city,
  consultancyType: lead.consultancyType,
  teamSize: lead.teamSize,
  branchCount: lead.branchCount,
  source: lead.source,
  campaign: lead.campaign,
  status: lead.status,
  pipelineStage: lead.pipelineStage,
  interestLevel: lead.interestLevel,
  priority: lead.priority,
  estimatedDealValue: lead.estimatedDealValue,
  desiredPlan: lead.desiredPlan,
  notes: lead.notes,
  nextFollowupAt: lead.nextFollowupAt,
  demoScheduledAt: lead.demoScheduledAt,
  followupCycleActive: lead.followupCycleActive,
  latestProposalStatus: lead.latestProposalStatus,
  latestDemoOutcome: lead.latestDemoOutcome,
  lostReason: lead.lostReason,
  wonAt: lead.wonAt,
  owner: serializeUserLite(lead.ownerUserId),
  assignedTo: serializeUserLite(lead.assignedTo),
  targetCountriesServed: lead.targetCountriesServed || [],
  lastActivityAt: lead.lastActivityAt,
  lastActivityType: lead.lastActivityType,
  createdAt: lead.createdAt,
  updatedAt: lead.updatedAt,
  ...extras,
});

const getSearchRegex = (value) =>
  value ? new RegExp(String(value).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;

const buildLeadQuery = async (req, extra = {}) => {
  const filters = [];
  const baseFilter = await buildSalesScopeFilter(req, extra);
  filters.push(baseFilter);

  const {
    search,
    stage,
    status,
    source,
    assignedTo,
    priority,
    desiredPlan,
    overdue,
    myCases,
  } = req.query;

  if (stage && stage !== 'all') {
    filters.push({ pipelineStage: normalizeStageKey(stage) });
  }
  if (status && status !== 'all') {
    filters.push({ status: normalizeLower(status) });
  }
  if (source && source !== 'all') {
    filters.push({ source: normalizeLower(source) });
  }
  if (assignedTo && assignedTo !== 'all' && mongoose.Types.ObjectId.isValid(assignedTo)) {
    filters.push({ assignedTo });
  }
  if (priority && priority !== 'all') {
    filters.push({ priority: normalizeLower(priority) });
  }
  if (desiredPlan && desiredPlan !== 'all') {
    filters.push({ desiredPlan: normalizeLower(desiredPlan) });
  }
  if (String(myCases || '').toLowerCase() === 'true') {
    filters.push({
      $or: [{ assignedTo: req.user._id }, { ownerUserId: req.user._id }],
    });
  }
  if (String(overdue || '').toLowerCase() === 'true') {
    filters.push({
      nextFollowupAt: { $lt: new Date() },
      followupCycleActive: true,
      status: { $nin: ['won', 'lost', 'onboarding'] },
    });
  }

  const searchRegex = getSearchRegex(search);
  if (searchRegex) {
    filters.push({
      $or: [
        { companyName: searchRegex },
        { contactPerson: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
        { country: searchRegex },
        { city: searchRegex },
        { notes: searchRegex },
      ],
    });
  }

  if (filters.length === 1) {
    return filters[0];
  }
  return { $and: filters };
};

const populateLeadUsers = (query) =>
  query
    .populate('ownerUserId', 'name email role primaryRoleKey')
    .populate('assignedTo', 'name email role primaryRoleKey');

const ensureLeadAccess = async (req, leadId) => {
  const filter = await buildSalesScopeFilter(req, { _id: leadId });
  return populateLeadUsers(SalesLead.findOne(filter));
};

const buildLeadDetailPayload = async (req, lead) => {
  const [activities, tasks, demos, proposals, opportunity, account, config] = await Promise.all([
    SalesActivity.find({ companyId: req.companyId, salesLeadId: lead._id })
      .populate('createdBy', 'name email role primaryRoleKey')
      .sort({ createdAt: -1 })
      .lean(),
    SalesTask.find({ companyId: req.companyId, salesLeadId: lead._id })
      .populate('assignedTo', 'name email role primaryRoleKey')
      .populate('completedBy', 'name email role primaryRoleKey')
      .sort({ dueAt: 1, createdAt: -1 })
      .lean(),
    DemoBooking.find({ companyId: req.companyId, salesLeadId: lead._id })
      .populate('assignedRep', 'name email role primaryRoleKey')
      .sort({ scheduledAt: -1 })
      .lean(),
    SalesProposal.find({ companyId: req.companyId, salesLeadId: lead._id })
      .sort({ createdAt: -1 })
      .lean(),
    SalesOpportunity.findOne({ companyId: req.companyId, salesLeadId: lead._id }).lean(),
    SalesAccount.findOne({ companyId: req.companyId, salesLeadId: lead._id })
      .populate('accountManagerId', 'name email role primaryRoleKey')
      .populate('onboardingManagerId', 'name email role primaryRoleKey')
      .lean(),
    ensureSalesConfig(req.companyId),
  ]);

  return {
    lead: mapLeadRecord(lead),
    activities,
    tasks,
    demos,
    proposals,
    opportunity,
    account,
    config,
    stageHistory: activities.filter((item) => item.type === 'stage_change'),
  };
};

const buildLeadSummaryExtras = async (companyId, leadIds = []) => {
  const objectIds = leadIds.map((id) => toObjectId(id)).filter(Boolean);
  if (!objectIds.length) {
    return {};
  }

  const [openTasks, opportunities, demos, proposals] = await Promise.all([
    SalesTask.aggregate([
      {
        $match: {
          companyId: toObjectId(companyId),
          salesLeadId: { $in: objectIds },
          status: { $in: ['open', 'overdue'] },
        },
      },
      {
        $group: {
          _id: '$salesLeadId',
          openTasks: { $sum: 1 },
          overdueTasks: {
            $sum: {
              $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0],
            },
          },
        },
      },
    ]),
    SalesOpportunity.find({ companyId, salesLeadId: { $in: objectIds } }).lean(),
    DemoBooking.find({ companyId, salesLeadId: { $in: objectIds } }).sort({ createdAt: -1 }).lean(),
    SalesProposal.find({ companyId, salesLeadId: { $in: objectIds } }).sort({ createdAt: -1 }).lean(),
  ]);

  const taskMap = openTasks.reduce((accumulator, item) => {
    accumulator[String(item._id)] = item;
    return accumulator;
  }, {});
  const opportunityMap = opportunities.reduce((accumulator, item) => {
    accumulator[String(item.salesLeadId)] = item;
    return accumulator;
  }, {});
  const demoMap = demos.reduce((accumulator, item) => {
    const key = String(item.salesLeadId);
    if (!accumulator[key]) {
      accumulator[key] = item;
    }
    return accumulator;
  }, {});
  const proposalMap = proposals.reduce((accumulator, item) => {
    const key = String(item.salesLeadId);
    if (!accumulator[key]) {
      accumulator[key] = item;
    }
    return accumulator;
  }, {});

  return leadIds.reduce((accumulator, id) => {
    const key = String(id);
    accumulator[key] = {
      openTasks: taskMap[key]?.openTasks || 0,
      overdueTasks: taskMap[key]?.overdueTasks || 0,
      opportunity: opportunityMap[key] || null,
      latestDemo: demoMap[key] || null,
      latestProposal: proposalMap[key] || null,
    };
    return accumulator;
  }, {});
};

const handleTerminalLeadState = async ({
  req,
  lead,
  config,
  stageKey,
  notes = '',
  lostReason = '',
  accountManagerId = null,
  onboardingManagerId = null,
  createInitialInvoice = true,
}) => {
  const stage = getStageConfig(config, stageKey);
  const normalizedStage = normalizeStageKey(stageKey);

  if (stage?.terminalType === 'lost' && !normalizeString(lostReason)) {
    throw new Error('Lost reason is required for lost deals.');
  }

  lead.pipelineStage = normalizedStage;
  lead.updatedBy = req.user._id;

  if (stage?.terminalType === 'won') {
    lead.status = 'won';
    lead.wonAt = new Date();
    lead.followupCycleActive = false;
    lead.nextFollowupAt = null;
    await cancelOpenFollowUpTasks(req.companyId, lead._id, 'Sales lead marked as won');
    const [opportunity, proposal] = await Promise.all([
      SalesOpportunity.findOne({ companyId: req.companyId, salesLeadId: lead._id }),
      SalesProposal.findOne({ companyId: req.companyId, salesLeadId: lead._id }).sort({
        createdAt: -1,
      }),
    ]);
    const account = await createOrUpdateSalesAccount({
      companyId: req.companyId,
      salesLead: lead,
      opportunity,
      proposal,
      actorUserId: req.user._id,
      onboardingManagerId,
      accountManagerId,
      createInitialInvoice,
    });
    const onboardingUsers = await findUsersByPlatformRole(req.companyId, [
      'onboarding_manager',
      'account_manager',
    ]);
    await notifyUsers({
      companyId: req.companyId,
      userIds: onboardingUsers.map((item) => item._id),
      title: 'Won deal ready for onboarding',
      message: `${lead.companyName} is ready for onboarding handoff.`,
      entityType: 'sales_account',
      entityId: account._id,
      link: '/platform/sales/accounts',
      metadata: { salesLeadId: lead._id },
    });
    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'onboarding',
      title: 'Won deal handed to onboarding',
      description: notes || 'Commercial deal accepted and onboarding handoff created.',
      outcome: 'won',
      metadata: {
        salesAccountId: account._id,
      },
    });
    return { account };
  }

  if (stage?.terminalType === 'lost') {
    lead.status = 'lost';
    lead.lostReason = normalizeString(lostReason);
    lead.followupCycleActive = false;
    lead.nextFollowupAt = null;
    await cancelOpenFollowUpTasks(req.companyId, lead._id, 'Sales lead marked as lost');
  } else if (stage?.terminalType === 'onboarding') {
    lead.status = 'onboarding';
    lead.followupCycleActive = false;
    lead.nextFollowupAt = null;
  } else {
    lead.status = 'open';
  }

  return { account: null };
};

exports.getDashboard = async (req, res) => {
  try {
    await runSalesReminderSweep(req.companyId);
    const config = await ensureSalesConfig(req.companyId);
    const leadFilter = await buildLeadQuery(req);
    const leads = await SalesLead.find(leadFilter).populate('assignedTo', 'name email').lean();
    const leadIds = leads.map((lead) => lead._id);
    const [opportunities, tasks, demos, proposals, accounts] = await Promise.all([
      SalesOpportunity.find({ companyId: req.companyId, salesLeadId: { $in: leadIds } }).lean(),
      SalesTask.find({ companyId: req.companyId, salesLeadId: { $in: leadIds } }).lean(),
      DemoBooking.find({ companyId: req.companyId, salesLeadId: { $in: leadIds } }).lean(),
      SalesProposal.find({ companyId: req.companyId, salesLeadId: { $in: leadIds } }).lean(),
      SalesAccount.find({ companyId: req.companyId }).lean(),
    ]);

    const totalLeads = leads.length;
    const qualifiedLeads = leads.filter((lead) =>
      [
        'qualified',
        'demo_scheduled',
        'demo_completed',
        'proposal_sent',
        'negotiation',
        'won',
        'onboarding',
      ].includes(lead.pipelineStage)
    ).length;
    const wonDeals = leads.filter(
      (lead) => lead.status === 'won' || lead.pipelineStage === 'won'
    ).length;
    const lostDeals = leads.filter(
      (lead) => lead.status === 'lost' || lead.pipelineStage === 'lost'
    ).length;
    const demosScheduled = demos.filter((demo) => demo.outcome === 'scheduled').length;
    const proposalsSent = proposals.filter((proposal) =>
      ['sent', 'viewed', 'accepted'].includes(proposal.status)
    ).length;
    const overdueTasks = tasks.filter(
      (task) =>
        ['open', 'overdue'].includes(task.status) &&
        task.dueAt &&
        new Date(task.dueAt).getTime() < Date.now()
    ).length;
    const pendingProposals = proposals.filter((proposal) =>
      ['sent', 'viewed'].includes(proposal.status)
    );
    const stalledDeals = leads.filter((lead) => {
      const lastActivity = new Date(lead.lastActivityAt || lead.updatedAt).getTime();
      return (
        Date.now() - lastActivity > 7 * 24 * 60 * 60 * 1000 &&
        !['won', 'lost'].includes(lead.status)
      );
    }).length;
    const pipelineValue = opportunities.reduce(
      (sum, opportunity) => sum + Number(opportunity.proposalValue || 0),
      0
    );
    const mrrForecast = Number(
      opportunities
        .reduce(
          (sum, opportunity) =>
            sum +
            (Number(opportunity.proposalValue || 0) * Number(opportunity.probability || 0)) /
              100,
          0
        )
        .toFixed(2)
    );
    const conversionRate = totalLeads
      ? Number(((wonDeals / totalLeads) * 100).toFixed(1))
      : 0;

    const salesBySource = Object.values(
      leads.reduce((accumulator, lead) => {
        const key = lead.source || 'unknown';
        accumulator[key] = accumulator[key] || { source: key, count: 0, won: 0, value: 0 };
        accumulator[key].count += 1;
        accumulator[key].value += Number(lead.estimatedDealValue || 0);
        if (lead.status === 'won') {
          accumulator[key].won += 1;
        }
        return accumulator;
      }, {})
    );

    const salesByRep = Object.values(
      leads.reduce((accumulator, lead) => {
        const key = String(lead.assignedTo?._id || lead.assignedTo || 'unassigned');
        accumulator[key] = accumulator[key] || {
          repId: key,
          repName: lead.assignedTo?.name || 'Unassigned',
          count: 0,
          won: 0,
          value: 0,
        };
        accumulator[key].count += 1;
        accumulator[key].value += Number(lead.estimatedDealValue || 0);
        if (lead.status === 'won') {
          accumulator[key].won += 1;
        }
        return accumulator;
      }, {})
    );

    const forecastByMonth = Object.values(
      opportunities.reduce((accumulator, opportunity) => {
        const closeDate = normalizeDate(opportunity.expectedCloseDate) || new Date();
        const key = closeDate.toISOString().slice(0, 7);
        accumulator[key] = accumulator[key] || {
          month: key,
          forecastValue: 0,
          weightedValue: 0,
        };
        accumulator[key].forecastValue += Number(opportunity.proposalValue || 0);
        accumulator[key].weightedValue +=
          (Number(opportunity.proposalValue || 0) * Number(opportunity.probability || 0)) / 100;
        return accumulator;
      }, {})
    ).sort((left, right) => left.month.localeCompare(right.month));

    const pipeline = (config.stages || []).map((stage) => {
      const stageLeads = leads.filter((lead) => lead.pipelineStage === stage.key);
      return {
        ...stage,
        count: stageLeads.length,
        value: stageLeads.reduce(
          (sum, lead) => sum + Number(lead.estimatedDealValue || 0),
          0
        ),
      };
    });

    return sendSuccess(res, 200, 'Sales dashboard loaded successfully', {
      viewerRole: req.user.primaryRoleKey || req.user.role,
      kpis: {
        totalLeads,
        qualifiedLeads,
        demosScheduled,
        proposalsSent,
        wonDeals,
        lostDeals,
        pipelineValue,
        mrrForecast,
        conversionRate,
        overdueTasks,
        stalledDeals,
        onboardingHandoffPending: accounts.filter(
          (account) => account.onboardingStatus === 'pending'
        ).length,
      },
      pipeline,
      salesBySource,
      salesByRep,
      forecastByMonth,
      pendingProposals: pendingProposals.slice(0, 8),
      overdueTasksList: tasks
        .filter((task) => task.status === 'overdue')
        .sort(
          (left, right) => new Date(left.dueAt).getTime() - new Date(right.dueAt).getTime()
        )
        .slice(0, 8),
      recentLeads: leads
        .sort(
          (left, right) =>
            new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
        )
        .slice(0, 8)
        .map((lead) => mapLeadRecord(lead)),
      upcomingDemos: demos
        .filter((demo) => new Date(demo.scheduledAt).getTime() >= Date.now())
        .sort(
          (left, right) =>
            new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime()
        )
        .slice(0, 8),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales dashboard', error.message);
  }
};

exports.getConfig = async (req, res) => {
  try {
    const config = await ensureSalesConfig(req.companyId);
    return sendSuccess(res, 200, 'Sales configuration fetched successfully', {
      config,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch sales configuration', error.message);
  }
};

exports.updateConfig = async (req, res) => {
  try {
    const currentConfig = await ensureSalesConfig(req.companyId);
    const payload = sanitizeSalesConfigPayload(req.body, currentConfig);
    const config = await require('../models/SalesPipelineConfig').findOneAndUpdate(
      { companyId: req.companyId },
      { $set: payload },
      { new: true, runValidators: true }
    );
    return sendSuccess(res, 200, 'Sales configuration updated successfully', { config });
  } catch (error) {
    return sendError(res, 400, 'Failed to update sales configuration', error.message);
  }
};

exports.getPipeline = async (req, res) => {
  try {
    const config = await ensureSalesConfig(req.companyId);
    const filter = await buildLeadQuery(req);
    const leads = await populateLeadUsers(SalesLead.find(filter)).sort({ updatedAt: -1 }).lean();
    const extraMap = await buildLeadSummaryExtras(
      req.companyId,
      leads.map((lead) => lead._id)
    );

    const board = (config.stages || []).map((stage) => {
      const stageLeads = leads
        .filter((lead) => lead.pipelineStage === stage.key)
        .map((lead) => mapLeadRecord(lead, extraMap[String(lead._id)] || {}));
      return {
        ...stage,
        count: stageLeads.length,
        value: stageLeads.reduce((sum, lead) => sum + Number(lead.estimatedDealValue || 0), 0),
        leads: stageLeads,
      };
    });

    return sendSuccess(res, 200, 'Sales pipeline loaded successfully', {
      stages: board,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales pipeline', error.message);
  }
};

exports.listLeads = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = await buildLeadQuery(req);
    const [total, leads] = await Promise.all([
      SalesLead.countDocuments(filter),
      populateLeadUsers(SalesLead.find(filter))
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const extraMap = await buildLeadSummaryExtras(
      req.companyId,
      leads.map((lead) => lead._id)
    );

    return sendSuccess(res, 200, 'Sales leads loaded successfully', {
      leads: leads.map((lead) => mapLeadRecord(lead, extraMap[String(lead._id)] || {})),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch sales leads', error.message);
  }
};

exports.createLead = async (req, res) => {
  try {
    const config = await ensureSalesConfig(req.companyId);

    if (!normalizeString(req.body.companyName) || !normalizeString(req.body.contactPerson)) {
      return sendError(res, 400, 'companyName and contactPerson are required');
    }

    const assignedTo =
      toObjectId(req.body.assignedTo) || toObjectId(req.body.ownerUserId) || req.user._id;

    const stageKey = normalizeStageKey(req.body.pipelineStage || 'new_lead');
    const lead = await SalesLead.create({
      companyId: req.companyId,
      companyName: normalizeString(req.body.companyName),
      contactPerson: normalizeString(req.body.contactPerson),
      email: normalizeLower(req.body.email),
      phone: normalizeString(req.body.phone),
      country: normalizeString(req.body.country),
      city: normalizeString(req.body.city),
      consultancyType: normalizeString(req.body.consultancyType),
      teamSize: Math.max(0, normalizeNumber(req.body.teamSize, 0)),
      branchCount: Math.max(0, normalizeNumber(req.body.branchCount, 0)),
      source: normalizeLower(req.body.source || 'manual'),
      campaign: normalizeString(req.body.campaign),
      targetCountriesServed: uniqueStrings(req.body.targetCountriesServed || []),
      status: ['won', 'lost', 'onboarding'].includes(stageKey) ? stageKey : 'open',
      pipelineStage: stageKey,
      interestLevel: ['low', 'medium', 'high'].includes(req.body.interestLevel)
        ? req.body.interestLevel
        : 'medium',
      priority: ['low', 'medium', 'high', 'urgent'].includes(req.body.priority)
        ? req.body.priority
        : getStageConfig(config, stageKey)?.defaultPriority || 'medium',
      estimatedDealValue: Math.max(0, normalizeNumber(req.body.estimatedDealValue, 0)),
      desiredPlan: normalizeLower(req.body.desiredPlan),
      notes: normalizeString(req.body.notes),
      ownerUserId: toObjectId(req.body.ownerUserId) || req.user._id,
      assignedTo,
      followupCycleActive: true,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    const scheduleSource = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const followupValidation = resolveWorkingSlot(
      scheduleSource.toISOString(),
      scheduleSource.toISOString().slice(11, 16),
      config,
      { minDate: new Date() }
    );
    const nextFollowupAt =
      followupValidation.suggestedAt ||
      (followupValidation.isValid ? followupValidation.scheduledAt : null);

    if (nextFollowupAt && config.mandatoryNextFollowUp !== false) {
      lead.nextFollowupAt = nextFollowupAt;
      await lead.save();
      await createSalesTask({
        companyId: req.companyId,
        salesLeadId: lead._id,
        assignedTo,
        type: 'followup',
        title: `First follow-up for ${lead.companyName}`,
        description: 'Initial SaaS sales follow-up',
        dueAt: nextFollowupAt,
        priority: lead.priority,
        sourceStage: lead.pipelineStage,
        metadata: { autoCreated: true },
      });
    }

    await SalesOpportunity.findOneAndUpdate(
      { companyId: req.companyId, salesLeadId: lead._id },
      {
        $set: {
          proposalValue: lead.estimatedDealValue,
          expectedCloseDate: normalizeDate(req.body.expectedCloseDate),
          probability: getStageConfig(config, stageKey)?.probability || 10,
          stage: stageKey,
          currency: normalizeString(req.body.currency || 'USD').toUpperCase(),
          competitors: uniqueStrings(req.body.competitors || []),
          objections: uniqueStrings(req.body.objections || []),
          selectedModules: uniqueStrings(req.body.selectedModules || []),
          userLimit: Math.max(0, normalizeNumber(req.body.userLimit, 0)),
          branchLimit: Math.max(0, normalizeNumber(req.body.branchLimit, 0)),
          onboardingFee: Math.max(0, normalizeNumber(req.body.onboardingFee, 0)),
          customSetupFee: Math.max(0, normalizeNumber(req.body.customSetupFee, 0)),
          updatedBy: req.user._id,
        },
        $setOnInsert: {
          companyId: req.companyId,
          salesLeadId: lead._id,
          createdBy: req.user._id,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'note',
      title: 'Sales lead created',
      description: lead.notes || 'Lead entered into the SaaS sales pipeline.',
      metadata: {
        pipelineStage: lead.pipelineStage,
      },
    });
    await syncLeadActivitySnapshot(lead, { type: 'lead_created' });
    await createNotification({
      companyId: req.companyId,
      userId: assignedTo,
      type: 'sales',
      title: 'New SaaS lead assigned',
      message: `${lead.companyName} has been assigned to you.`,
      entityType: 'sales_lead',
      entityId: lead._id,
      link: `/platform/sales/leads/${lead._id}`,
    });

    const createdLead = await ensureLeadAccess(req, lead._id);
    return sendSuccess(res, 201, 'Sales lead created successfully', {
      lead: mapLeadRecord(createdLead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to create sales lead', error.message);
  }
};

exports.getLeadDetail = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }
    const detail = await buildLeadDetailPayload(
      req,
      lead.toObject ? lead.toObject() : lead
    );
    return sendSuccess(res, 200, 'Sales lead loaded successfully', detail);
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales lead', error.message);
  }
};

exports.updateLead = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    const config = await ensureSalesConfig(req.companyId);
    if (typeof req.body.companyName === 'string') {
      lead.companyName = normalizeString(req.body.companyName);
    }
    if (typeof req.body.contactPerson === 'string') {
      lead.contactPerson = normalizeString(req.body.contactPerson);
    }
    if (typeof req.body.email === 'string') {
      lead.email = normalizeLower(req.body.email);
    }
    if (typeof req.body.phone === 'string') {
      lead.phone = normalizeString(req.body.phone);
    }
    if (typeof req.body.country === 'string') {
      lead.country = normalizeString(req.body.country);
    }
    if (typeof req.body.city === 'string') {
      lead.city = normalizeString(req.body.city);
    }
    if (typeof req.body.consultancyType === 'string') {
      lead.consultancyType = normalizeString(req.body.consultancyType);
    }
    if (typeof req.body.teamSize !== 'undefined') {
      lead.teamSize = Math.max(0, normalizeNumber(req.body.teamSize, lead.teamSize));
    }
    if (typeof req.body.branchCount !== 'undefined') {
      lead.branchCount = Math.max(0, normalizeNumber(req.body.branchCount, lead.branchCount));
    }
    if (typeof req.body.source === 'string') {
      lead.source = normalizeLower(req.body.source);
    }
    if (typeof req.body.campaign === 'string') {
      lead.campaign = normalizeString(req.body.campaign);
    }
    if (typeof req.body.priority === 'string') {
      lead.priority = normalizeLower(req.body.priority);
    }
    if (typeof req.body.interestLevel === 'string') {
      lead.interestLevel = normalizeLower(req.body.interestLevel);
    }
    if (typeof req.body.estimatedDealValue !== 'undefined') {
      lead.estimatedDealValue = Math.max(0, normalizeNumber(req.body.estimatedDealValue, 0));
    }
    if (typeof req.body.desiredPlan === 'string') {
      lead.desiredPlan = normalizeLower(req.body.desiredPlan);
    }
    if (typeof req.body.notes === 'string') {
      lead.notes = normalizeString(req.body.notes);
    }
    if (Array.isArray(req.body.targetCountriesServed)) {
      lead.targetCountriesServed = uniqueStrings(req.body.targetCountriesServed);
    }

    if (req.body.assignedTo && mongoose.Types.ObjectId.isValid(req.body.assignedTo)) {
      lead.assignedTo = req.body.assignedTo;
    }
    if (req.body.ownerUserId && mongoose.Types.ObjectId.isValid(req.body.ownerUserId)) {
      lead.ownerUserId = req.body.ownerUserId;
    }

    if (req.body.nextFollowupDate || req.body.nextFollowupTime) {
      const validation = resolveWorkingSlot(
        req.body.nextFollowupDate || new Date().toISOString(),
        req.body.nextFollowupTime || '10:00',
        config,
        { minDate: new Date() }
      );
      if (!validation.isValid) {
        return sendError(res, 400, validation.message, {
          suggestedAt: validation.suggestedAt,
        });
      }
      lead.nextFollowupAt = validation.scheduledAt;
      lead.followupCycleActive = true;
    }

    lead.updatedBy = req.user._id;
    await lead.save();

    await SalesOpportunity.findOneAndUpdate(
      { companyId: req.companyId, salesLeadId: lead._id },
      {
        $set: {
          proposalValue: lead.estimatedDealValue,
          expectedCloseDate: normalizeDate(req.body.expectedCloseDate),
          currency: normalizeString(req.body.currency || 'USD').toUpperCase(),
          competitors: Array.isArray(req.body.competitors)
            ? uniqueStrings(req.body.competitors)
            : undefined,
          objections: Array.isArray(req.body.objections)
            ? uniqueStrings(req.body.objections)
            : undefined,
          selectedModules: Array.isArray(req.body.selectedModules)
            ? uniqueStrings(req.body.selectedModules)
            : undefined,
          userLimit:
            typeof req.body.userLimit !== 'undefined'
              ? Math.max(0, normalizeNumber(req.body.userLimit, 0))
              : undefined,
          branchLimit:
            typeof req.body.branchLimit !== 'undefined'
              ? Math.max(0, normalizeNumber(req.body.branchLimit, 0))
              : undefined,
          onboardingFee:
            typeof req.body.onboardingFee !== 'undefined'
              ? Math.max(0, normalizeNumber(req.body.onboardingFee, 0))
              : undefined,
          customSetupFee:
            typeof req.body.customSetupFee !== 'undefined'
              ? Math.max(0, normalizeNumber(req.body.customSetupFee, 0))
              : undefined,
          updatedBy: req.user._id,
        },
      },
      { new: true }
    );

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'note',
      title: 'Sales lead updated',
      description: normalizeString(req.body.activityNote || 'Lead record updated.'),
    });
    await syncLeadActivitySnapshot(lead, { type: 'lead_updated' });

    const updatedLead = await ensureLeadAccess(req, req.params.id);
    return sendSuccess(res, 200, 'Sales lead updated successfully', {
      lead: mapLeadRecord(updatedLead),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to update sales lead', error.message);
  }
};

exports.moveLeadStage = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }
    const config = await ensureSalesConfig(req.companyId);
    const previousStage = lead.pipelineStage;
    const nextStage = normalizeStageKey(req.body.stage || req.body.pipelineStage);
    const stage = getStageConfig(config, nextStage);

    if (!stage) {
      return sendError(res, 400, 'Invalid sales stage');
    }
    if (stage.requireNotesOnEntry && !normalizeString(req.body.notes)) {
      return sendError(res, 400, 'Notes are required for this stage transition');
    }

    const { account } = await handleTerminalLeadState({
      req,
      lead,
      config,
      stageKey: nextStage,
      notes: req.body.notes,
      lostReason: req.body.lostReason,
      accountManagerId: toObjectId(req.body.accountManagerId),
      onboardingManagerId: toObjectId(req.body.onboardingManagerId),
      createInitialInvoice: req.body.createInitialInvoice !== false,
    });

    if (!['won', 'lost', 'onboarding'].includes(lead.status)) {
      lead.pipelineStage = nextStage;
      lead.status = stage.terminalType === 'active' ? 'open' : lead.status;
    }

    lead.updatedBy = req.user._id;
    // Atomic save guarded by the previously-observed pipelineStage so concurrent stage moves
    // don't silently overwrite each other.
    const stageUpdate = await SalesLead.findOneAndUpdate(
      { _id: lead._id, companyId: req.companyId, pipelineStage: previousStage },
      {
        $set: {
          pipelineStage: lead.pipelineStage,
          status: lead.status,
          updatedBy: lead.updatedBy,
        },
      },
      { new: true }
    );
    if (!stageUpdate) {
      return sendError(res, 409, 'Sales stage was changed by another user. Please refresh and retry.');
    }

    await SalesOpportunity.findOneAndUpdate(
      { companyId: req.companyId, salesLeadId: lead._id },
      {
        $set: {
          stage: nextStage,
          probability: stage.probability,
          proposalValue: lead.estimatedDealValue,
          lostReason: stage.terminalType === 'lost' ? normalizeString(req.body.lostReason) : '',
          wonAt: stage.terminalType === 'won' ? new Date() : null,
          updatedBy: req.user._id,
        },
        $setOnInsert: {
          companyId: req.companyId,
          salesLeadId: lead._id,
          createdBy: req.user._id,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const stageActivity = await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'stage_change',
      title: `Moved from ${previousStage} to ${nextStage}`,
      description: normalizeString(req.body.notes || 'Sales stage updated.'),
      outcome: nextStage,
      metadata: {
        previousStage,
        nextStage,
      },
    });

    await applyStageAutomation({
      companyId: req.companyId,
      config,
      salesLead: lead,
      stageKey: nextStage,
      actorUserId: req.user._id,
    });

    if (lead.assignedTo) {
      await createNotification({
        companyId: req.companyId,
        userId: lead.assignedTo,
        type: 'sales',
        title: 'Sales stage updated',
        message: `${lead.companyName} moved to ${stage.name}.`,
        entityType: 'sales_lead',
        entityId: lead._id,
        link: `/platform/sales/leads/${lead._id}`,
        metadata: { activityId: stageActivity._id },
      });
    }

    await syncLeadActivitySnapshot(lead, { type: 'stage_change' });
    const refreshedLead = await ensureLeadAccess(req, lead._id);
    return sendSuccess(res, 200, 'Sales stage updated successfully', {
      lead: mapLeadRecord(refreshedLead),
      account,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to move sales lead stage', error.message);
  }
};

exports.addActivity = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    if (!normalizeString(req.body.title)) {
      return sendError(res, 400, 'Activity title is required');
    }

    const activity = await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: normalizeLower(req.body.type || 'note'),
      title: normalizeString(req.body.title),
      description: normalizeString(req.body.description),
      outcome: normalizeString(req.body.outcome),
      dueAt: normalizeDate(req.body.dueAt),
      completedAt: normalizeDate(req.body.completedAt),
      metadata:
        req.body.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {},
    });

    await syncLeadActivitySnapshot(lead, { type: activity.type });
    return sendSuccess(res, 201, 'Sales activity logged successfully', { activity });
  } catch (error) {
    return sendError(res, 400, 'Failed to log sales activity', error.message);
  }
};

exports.createTask = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    const config = await ensureSalesConfig(req.companyId);
    const assignedTo = toObjectId(req.body.assignedTo) || lead.assignedTo || req.user._id;
    let dueAt = normalizeDate(req.body.dueAt);

    if (normalizeLower(req.body.type) === 'followup') {
      const validation = resolveWorkingSlot(
        req.body.dueDate || req.body.dueAt,
        req.body.dueTime || (req.body.dueAt ? String(req.body.dueAt).slice(11, 16) : '10:00'),
        config,
        { minDate: new Date() }
      );
      if (!validation.isValid) {
        return sendError(res, 400, validation.message, {
          suggestedAt: validation.suggestedAt,
        });
      }
      dueAt = validation.scheduledAt;
      // Atomic update: avoid clobbering concurrent edits to the lead document.
      const updatedLead = await SalesLead.findOneAndUpdate(
        { _id: lead._id, companyId: req.companyId },
        {
          $set: {
            nextFollowupAt: validation.scheduledAt,
            followupCycleActive: true,
          },
        },
        { new: true }
      );
      if (updatedLead) {
        lead.nextFollowupAt = updatedLead.nextFollowupAt;
        lead.followupCycleActive = updatedLead.followupCycleActive;
      }
    }

    const activity = await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: normalizeLower(req.body.type || 'followup'),
      title: normalizeString(req.body.activityTitle || req.body.title || 'Sales task created'),
      description: normalizeString(req.body.description),
      outcome: '',
    });

    const task = await createSalesTask({
      companyId: req.companyId,
      salesLeadId: lead._id,
      assignedTo,
      type: normalizeLower(req.body.type || 'followup'),
      title: normalizeString(req.body.title || 'Sales follow-up'),
      description: normalizeString(req.body.description),
      dueAt,
      priority: normalizeLower(req.body.priority || lead.priority || 'medium'),
      sourceStage: lead.pipelineStage,
      sourceActivityId: activity._id,
      metadata:
        req.body.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {},
    });

    if (String(assignedTo) !== String(req.user._id)) {
      await createNotification({
        companyId: req.companyId,
        userId: assignedTo,
        type: 'sales',
        title: 'New sales task assigned',
        message: `${task.title} was assigned to you for ${lead.companyName}.`,
        entityType: 'sales_task',
        entityId: task._id,
        link: `/platform/sales/leads/${lead._id}`,
      });
    }
    await syncLeadActivitySnapshot(lead, { type: 'task_created' });
    return sendSuccess(res, 201, 'Sales task created successfully', { task });
  } catch (error) {
    return sendError(res, 400, 'Failed to create sales task', error.message);
  }
};

exports.completeTask = async (req, res) => {
  try {
    const task = await SalesTask.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    });
    if (!task) {
      return sendError(res, 404, 'Sales task not found');
    }

    const lead = await ensureLeadAccess(req, task.salesLeadId);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    const config = await ensureSalesConfig(req.companyId);
    task.status = 'completed';
    task.completedAt = new Date();
    task.completedBy = req.user._id;
    task.completionNote = normalizeString(req.body.completionNote || req.body.notes);
    task.metadata = {
      ...(task.metadata || {}),
      completedOutcome: normalizeLower(req.body.outcome),
    };
    await task.save();

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: task.type === 'followup' ? 'followup' : 'note',
      title: `${task.title} completed`,
      description: task.completionNote || 'Sales task completed.',
      outcome: normalizeLower(req.body.outcome || 'completed'),
      completedAt: task.completedAt,
    });

    const outcome = normalizeLower(req.body.outcome);
    if (task.type === 'followup' && !['won', 'lost', 'onboarding'].includes(lead.status)) {
      if (outcome === 'won' || req.body.markWon === true) {
        await handleTerminalLeadState({
          req,
          lead,
          config,
          stageKey: 'won',
          notes: task.completionNote,
          accountManagerId: toObjectId(req.body.accountManagerId),
          onboardingManagerId: toObjectId(req.body.onboardingManagerId),
          createInitialInvoice: req.body.createInitialInvoice !== false,
        });
      } else if (outcome === 'lost' || req.body.markLost === true) {
        await handleTerminalLeadState({
          req,
          lead,
          config,
          stageKey: 'lost',
          notes: task.completionNote,
          lostReason: req.body.lostReason,
        });
      } else if (config.mandatoryNextFollowUp !== false) {
        const validation = resolveWorkingSlot(
          req.body.nextFollowupDate,
          req.body.nextFollowupTime,
          config,
          { minDate: new Date(task.completedAt.getTime()) }
        );
        if (!validation.isValid) {
          return sendError(res, 400, 'Next follow-up is required inside working hours.', {
            suggestedAt: validation.suggestedAt,
          });
        }
        const nextTask = await createSalesTask({
          companyId: req.companyId,
          salesLeadId: lead._id,
          assignedTo: toObjectId(req.body.assignedTo) || lead.assignedTo || req.user._id,
          type: 'followup',
          title: normalizeString(req.body.nextTitle || `Next follow-up for ${lead.companyName}`),
          description: normalizeString(
            req.body.nextDescription || 'Automated next sales follow-up.'
          ),
          dueAt: validation.scheduledAt,
          priority: normalizeLower(req.body.priority || lead.priority || 'medium'),
          sourceStage: lead.pipelineStage,
          metadata: {
            previousTaskId: task._id,
            autoCreated: true,
          },
        });
        lead.nextFollowupAt = validation.scheduledAt;
        lead.followupCycleActive = true;
        await lead.save();
        await createNotification({
          companyId: req.companyId,
          userId: nextTask.assignedTo,
          type: 'sales',
          title: 'Next follow-up scheduled',
          message: `${lead.companyName} has a new required follow-up.`,
          entityType: 'sales_task',
          entityId: nextTask._id,
          link: `/platform/sales/leads/${lead._id}`,
        });
      }
    }

    await syncLeadActivitySnapshot(lead, { type: 'task_completed' });
    return sendSuccess(res, 200, 'Sales task completed successfully', { task });
  } catch (error) {
    return sendError(res, 400, 'Failed to complete sales task', error.message);
  }
};

exports.scheduleDemo = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    const config = await ensureSalesConfig(req.companyId);
    const validation = resolveWorkingSlot(
      req.body.scheduledDate || req.body.scheduledAt,
      req.body.scheduledTime ||
        (req.body.scheduledAt ? String(req.body.scheduledAt).slice(11, 16) : '10:00'),
      config,
      { minDate: new Date() }
    );

    if (!validation.isValid) {
      return sendError(res, 400, validation.message, { suggestedAt: validation.suggestedAt });
    }

    const assignedRep = toObjectId(req.body.assignedRep) || lead.assignedTo || req.user._id;
    const demo = await DemoBooking.create({
      companyId: req.companyId,
      salesLeadId: lead._id,
      scheduledAt: validation.scheduledAt,
      duration: Math.max(15, normalizeNumber(req.body.duration, 45)),
      meetingLink: normalizeString(req.body.meetingLink),
      assignedRep,
      outcome: 'scheduled',
      followupRequired: req.body.followupRequired !== false,
      notes: normalizeString(req.body.notes),
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });

    lead.demoScheduledAt = demo.scheduledAt;
    lead.latestDemoOutcome = 'scheduled';
    lead.pipelineStage = ['won', 'lost', 'onboarding'].includes(lead.pipelineStage)
      ? lead.pipelineStage
      : 'demo_scheduled';
    await lead.save();

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'demo',
      title: 'Product demo scheduled',
      description: demo.notes || 'Demo booked for prospect.',
      outcome: 'scheduled',
      dueAt: demo.scheduledAt,
      metadata: { demoId: demo._id },
    });

    await createSalesTask({
      companyId: req.companyId,
      salesLeadId: lead._id,
      assignedTo: assignedRep,
      type: 'demo',
      title: `Prepare demo for ${lead.companyName}`,
      description: demo.notes || 'Upcoming sales demo.',
      dueAt: demo.scheduledAt,
      priority: 'high',
      sourceStage: lead.pipelineStage,
      metadata: { demoId: demo._id },
    });

    await createNotification({
      companyId: req.companyId,
      userId: assignedRep,
      type: 'sales',
      title: 'New demo scheduled',
      message: `${lead.companyName} has a demo scheduled for ${demo.scheduledAt.toLocaleString()}.`,
      entityType: 'sales_demo',
      entityId: demo._id,
      link: `/platform/sales/leads/${lead._id}`,
    });

    await syncLeadActivitySnapshot(lead, { type: 'demo_scheduled' });
    return sendSuccess(res, 201, 'Demo scheduled successfully', { demo });
  } catch (error) {
    return sendError(res, 400, 'Failed to schedule demo', error.message);
  }
};

exports.updateDemo = async (req, res) => {
  try {
    const demo = await DemoBooking.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    });
    if (!demo) {
      return sendError(res, 404, 'Demo booking not found');
    }

    const lead = await ensureLeadAccess(req, demo.salesLeadId);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    if (req.body.scheduledAt || req.body.scheduledDate) {
      const config = await ensureSalesConfig(req.companyId);
      const validation = resolveWorkingSlot(
        req.body.scheduledDate || req.body.scheduledAt,
        req.body.scheduledTime ||
          (req.body.scheduledAt ? String(req.body.scheduledAt).slice(11, 16) : '10:00'),
        config,
        { minDate: new Date() }
      );
      if (!validation.isValid) {
        return sendError(res, 400, validation.message, {
          suggestedAt: validation.suggestedAt,
        });
      }
      demo.scheduledAt = validation.scheduledAt;
    }

    if (typeof req.body.duration !== 'undefined') {
      demo.duration = Math.max(15, normalizeNumber(req.body.duration, demo.duration));
    }
    if (typeof req.body.meetingLink === 'string') {
      demo.meetingLink = normalizeString(req.body.meetingLink);
    }
    if (typeof req.body.outcome === 'string') {
      demo.outcome = normalizeLower(req.body.outcome);
    }
    if (typeof req.body.followupRequired !== 'undefined') {
      demo.followupRequired = Boolean(req.body.followupRequired);
    }
    if (typeof req.body.notes === 'string') {
      demo.notes = normalizeString(req.body.notes);
    }
    demo.updatedBy = req.user._id;
    await demo.save();

    if (['attended', 'ready_for_proposal'].includes(demo.outcome)) {
      lead.pipelineStage = 'demo_completed';
      lead.latestDemoOutcome = demo.outcome;
      await lead.save();
    } else if (demo.outcome === 'no_show') {
      lead.latestDemoOutcome = 'no_show';
      await lead.save();
    }

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'demo',
      title: 'Demo updated',
      description: demo.notes || 'Demo record updated.',
      outcome: demo.outcome,
      metadata: { demoId: demo._id },
    });

    if (demo.outcome === 'ready_for_proposal') {
      await createSalesTask({
        companyId: req.companyId,
        salesLeadId: lead._id,
        assignedTo: lead.assignedTo || req.user._id,
        type: 'proposal',
        title: `Prepare proposal for ${lead.companyName}`,
        description: 'Prospect is ready for a commercial proposal.',
        dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        priority: 'high',
        sourceStage: lead.pipelineStage,
        metadata: { demoId: demo._id },
      });
    }

    await syncLeadActivitySnapshot(lead, { type: 'demo_updated' });
    return sendSuccess(res, 200, 'Demo updated successfully', { demo });
  } catch (error) {
    return sendError(res, 400, 'Failed to update demo', error.message);
  }
};

exports.createProposal = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    const config = await ensureSalesConfig(req.companyId);
    const totals = calculateProposalTotals(req.body);
    const validUntil =
      normalizeDate(req.body.validUntil) ||
      new Date(
        Date.now() + Number(config.defaultProposalValidityDays || 14) * 24 * 60 * 60 * 1000
      );
    const proposalNumber = await generateProposalNumber(req.companyId);

    const opportunity = await SalesOpportunity.findOneAndUpdate(
      { companyId: req.companyId, salesLeadId: lead._id },
      {
        $set: {
          proposalValue: totals.totalValue,
          expectedCloseDate: normalizeDate(req.body.expectedCloseDate),
          probability: Math.max(0, Math.min(100, normalizeNumber(req.body.probability, 70))),
          stage: lead.pipelineStage,
          currency: normalizeString(req.body.currency || 'USD').toUpperCase(),
          competitors: uniqueStrings(req.body.competitors || []),
          objections: uniqueStrings(req.body.objections || []),
          selectedModules: uniqueStrings(req.body.modules || []),
          userLimit: Math.max(0, normalizeNumber(req.body.userLimit, 0)),
          branchLimit: Math.max(0, normalizeNumber(req.body.branchLimit, 0)),
          onboardingFee: totals.onboardingFee,
          customSetupFee: totals.setupFee,
          updatedBy: req.user._id,
        },
        $setOnInsert: {
          companyId: req.companyId,
          salesLeadId: lead._id,
          createdBy: req.user._id,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const proposal = await SalesProposal.create({
      companyId: req.companyId,
      salesLeadId: lead._id,
      opportunityId: opportunity._id,
      proposalNumber,
      planKey: normalizeLower(req.body.planKey || lead.desiredPlan),
      planName: normalizeString(req.body.planName || req.body.planKey || lead.desiredPlan),
      currency: normalizeString(req.body.currency || 'USD').toUpperCase(),
      ...totals,
      userLimit: Math.max(0, normalizeNumber(req.body.userLimit, 0)),
      branchLimit: Math.max(0, normalizeNumber(req.body.branchLimit, 0)),
      modules: uniqueStrings(req.body.modules || []),
      status: ['draft', 'sent', 'viewed', 'accepted', 'rejected'].includes(req.body.status)
        ? req.body.status
        : 'draft',
      sentAt: req.body.status === 'sent' ? new Date() : null,
      validUntil,
      notes: normalizeString(req.body.notes),
      createdBy: req.user._id,
      updatedBy: req.user._id,
      metadata: {
        shareUrl: normalizeString(req.body.shareUrl),
      },
    });

    lead.latestProposalStatus = proposal.status;
    lead.desiredPlan = proposal.planKey || lead.desiredPlan;
    lead.estimatedDealValue = proposal.totalValue;
    if (proposal.status === 'sent' && !['won', 'lost'].includes(lead.status)) {
      lead.pipelineStage = 'proposal_sent';
    }
    await lead.save();

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'proposal',
      title: `Proposal ${proposal.status}`,
      description: proposal.notes || 'Commercial proposal created.',
      outcome: proposal.status,
      metadata: { proposalId: proposal._id },
    });

    if (proposal.status === 'sent') {
      const followupDue = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      await createSalesTask({
        companyId: req.companyId,
        salesLeadId: lead._id,
        assignedTo: lead.assignedTo || req.user._id,
        type: 'followup',
        title: `Proposal follow-up for ${lead.companyName}`,
        description: 'Review proposal response and next actions.',
        dueAt: followupDue,
        priority: 'high',
        sourceStage: 'proposal_sent',
        metadata: { proposalId: proposal._id },
      });
    }

    await syncLeadActivitySnapshot(lead, { type: 'proposal_created' });
    return sendSuccess(res, 201, 'Proposal created successfully', {
      proposal,
      opportunity,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to create proposal', error.message);
  }
};

exports.updateProposal = async (req, res) => {
  try {
    const proposal = await SalesProposal.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    });
    if (!proposal) {
      return sendError(res, 404, 'Proposal not found');
    }

    const lead = await ensureLeadAccess(req, proposal.salesLeadId);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }
    const config = await ensureSalesConfig(req.companyId);

    const nextStatus = ['draft', 'sent', 'viewed', 'accepted', 'rejected'].includes(req.body.status)
      ? req.body.status
      : proposal.status;
    const totals = calculateProposalTotals({
      subtotal: typeof req.body.subtotal !== 'undefined' ? req.body.subtotal : proposal.subtotal,
      proposalValue:
        typeof req.body.proposalValue !== 'undefined' ? req.body.proposalValue : proposal.subtotal,
      discountType:
        typeof req.body.discountType === 'string' ? req.body.discountType : proposal.discountType,
      discountValue:
        typeof req.body.discountValue !== 'undefined'
          ? req.body.discountValue
          : proposal.discountValue,
      onboardingFee:
        typeof req.body.onboardingFee !== 'undefined'
          ? req.body.onboardingFee
          : proposal.onboardingFee,
      setupFee: typeof req.body.setupFee !== 'undefined' ? req.body.setupFee : proposal.setupFee,
    });

    proposal.planKey = normalizeLower(req.body.planKey || proposal.planKey);
    proposal.planName = normalizeString(req.body.planName || proposal.planName);
    proposal.currency = normalizeString(req.body.currency || proposal.currency || 'USD').toUpperCase();
    proposal.subtotal = totals.subtotal;
    proposal.discountType = totals.discountType;
    proposal.discountValue = totals.discountValue;
    proposal.onboardingFee = totals.onboardingFee;
    proposal.setupFee = totals.setupFee;
    proposal.totalValue = totals.totalValue;
    proposal.userLimit =
      typeof req.body.userLimit !== 'undefined'
        ? Math.max(0, normalizeNumber(req.body.userLimit, 0))
        : proposal.userLimit;
    proposal.branchLimit =
      typeof req.body.branchLimit !== 'undefined'
        ? Math.max(0, normalizeNumber(req.body.branchLimit, 0))
        : proposal.branchLimit;
    proposal.modules = Array.isArray(req.body.modules)
      ? uniqueStrings(req.body.modules)
      : proposal.modules;
    proposal.notes =
      typeof req.body.notes === 'string' ? normalizeString(req.body.notes) : proposal.notes;
    proposal.status = nextStatus;
    proposal.sentAt = nextStatus === 'sent' ? proposal.sentAt || new Date() : proposal.sentAt;
    proposal.viewedAt = nextStatus === 'viewed' ? proposal.viewedAt || new Date() : proposal.viewedAt;
    proposal.acceptedAt =
      nextStatus === 'accepted' ? proposal.acceptedAt || new Date() : proposal.acceptedAt;
    proposal.rejectedAt =
      nextStatus === 'rejected' ? proposal.rejectedAt || new Date() : proposal.rejectedAt;
    proposal.updatedBy = req.user._id;
    await proposal.save();

    lead.latestProposalStatus = nextStatus;
    lead.desiredPlan = proposal.planKey || lead.desiredPlan;
    lead.estimatedDealValue = proposal.totalValue;
    await lead.save();

    await SalesOpportunity.findOneAndUpdate(
      { companyId: req.companyId, salesLeadId: lead._id },
      {
        $set: {
          proposalValue: proposal.totalValue,
          stage: lead.pipelineStage,
          probability:
            nextStatus === 'accepted'
              ? 100
              : nextStatus === 'rejected'
                ? 0
                : getStageConfig(config, lead.pipelineStage)?.probability || 70,
          selectedModules: proposal.modules,
          userLimit: proposal.userLimit,
          branchLimit: proposal.branchLimit,
          onboardingFee: proposal.onboardingFee,
          customSetupFee: proposal.setupFee,
          wonAt: nextStatus === 'accepted' ? new Date() : null,
          updatedBy: req.user._id,
        },
      },
      { new: true }
    );

    if (nextStatus === 'accepted') {
      await handleTerminalLeadState({
        req,
        lead,
        config,
        stageKey: 'won',
        notes: proposal.notes,
        accountManagerId: toObjectId(req.body.accountManagerId),
        onboardingManagerId: toObjectId(req.body.onboardingManagerId),
        createInitialInvoice: req.body.createInitialInvoice !== false,
      });
    }

    if (nextStatus === 'rejected' && req.body.markLost === true) {
      await handleTerminalLeadState({
        req,
        lead,
        config,
        stageKey: 'lost',
        notes: proposal.notes,
        lostReason: req.body.lostReason,
      });
    }

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'proposal',
      title: `Proposal ${nextStatus}`,
      description: proposal.notes || 'Proposal status updated.',
      outcome: nextStatus,
      metadata: { proposalId: proposal._id },
    });

    await syncLeadActivitySnapshot(lead, { type: 'proposal_updated' });
    return sendSuccess(res, 200, 'Proposal updated successfully', { proposal });
  } catch (error) {
    return sendError(res, 400, 'Failed to update proposal', error.message);
  }
};

exports.getLookup = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = await buildLeadQuery(req);
    const [total, leads] = await Promise.all([
      SalesLead.countDocuments(filter),
      populateLeadUsers(SalesLead.find(filter))
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const extraMap = await buildLeadSummaryExtras(
      req.companyId,
      leads.map((lead) => lead._id)
    );

    const rows = leads.map((lead) => {
      const extras = extraMap[String(lead._id)] || {};
      return {
        ...mapLeadRecord(lead),
        probability: extras.opportunity?.probability || 0,
        proposalStatus: extras.latestProposal?.status || lead.latestProposalStatus,
        proposalValue:
          extras.latestProposal?.totalValue ||
          extras.opportunity?.proposalValue ||
          lead.estimatedDealValue,
        demoOutcome: extras.latestDemo?.outcome || lead.latestDemoOutcome,
        openTasks: extras.openTasks || 0,
        overdueTasks: extras.overdueTasks || 0,
        lastProposalNumber: extras.latestProposal?.proposalNumber || '',
        expectedCloseDate: extras.opportunity?.expectedCloseDate || null,
      };
    });

    return sendSuccess(res, 200, 'Sales lookup loaded successfully', {
      rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales lookup', error.message);
  }
};

exports.patchLookupRow = async (req, res) => {
  try {
    const lead = await ensureLeadAccess(req, req.params.id);
    if (!lead) {
      return sendError(res, 404, 'Sales lead not found');
    }

    const config = await ensureSalesConfig(req.companyId);
    if (typeof req.body.priority === 'string') {
      lead.priority = normalizeLower(req.body.priority);
    }
    if (typeof req.body.notes === 'string') {
      lead.notes = normalizeString(req.body.notes);
    }
    if (typeof req.body.desiredPlan === 'string') {
      lead.desiredPlan = normalizeLower(req.body.desiredPlan);
    }
    if (typeof req.body.estimatedDealValue !== 'undefined') {
      lead.estimatedDealValue = Math.max(0, normalizeNumber(req.body.estimatedDealValue, 0));
    }
    if (typeof req.body.pipelineStage === 'string') {
      const stage = getStageConfig(config, req.body.pipelineStage);
      if (!stage) {
        return sendError(res, 400, 'Invalid sales stage');
      }
      lead.pipelineStage = stage.key;
      lead.status =
        stage.terminalType === 'won'
          ? 'won'
          : stage.terminalType === 'lost'
            ? 'lost'
            : stage.terminalType === 'onboarding'
              ? 'onboarding'
              : 'open';
    }
    if (req.body.assignedTo && mongoose.Types.ObjectId.isValid(req.body.assignedTo)) {
      lead.assignedTo = req.body.assignedTo;
    }
    if (req.body.nextFollowupDate || req.body.nextFollowupTime) {
      const validation = resolveWorkingSlot(
        req.body.nextFollowupDate || new Date().toISOString(),
        req.body.nextFollowupTime || '10:00',
        config,
        { minDate: new Date() }
      );
      if (!validation.isValid) {
        return sendError(res, 400, validation.message, {
          suggestedAt: validation.suggestedAt,
        });
      }
      lead.nextFollowupAt = validation.scheduledAt;
      lead.followupCycleActive = true;
    }
    lead.updatedBy = req.user._id;
    await lead.save();

    await SalesOpportunity.findOneAndUpdate(
      { companyId: req.companyId, salesLeadId: lead._id },
      {
        $set: {
          probability:
            typeof req.body.probability !== 'undefined'
              ? Math.max(0, Math.min(100, normalizeNumber(req.body.probability, 0)))
              : undefined,
          proposalValue:
            typeof req.body.proposalValue !== 'undefined'
              ? Math.max(0, normalizeNumber(req.body.proposalValue, 0))
              : undefined,
          expectedCloseDate: normalizeDate(req.body.expectedCloseDate),
          updatedBy: req.user._id,
        },
      },
      { new: true }
    );

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: lead._id,
      createdBy: req.user._id,
      type: 'note',
      title: 'Lookup row updated',
      description: normalizeString(req.body.activityNote || 'Inline sales lookup update.'),
    });

    const refreshed = await ensureLeadAccess(req, lead._id);
    return sendSuccess(res, 200, 'Sales lookup row updated successfully', {
      row: mapLeadRecord(refreshed),
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to update sales lookup row', error.message);
  }
};

exports.bulkUpdateLookup = async (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids)
      ? req.body.ids.filter((value) => mongoose.Types.ObjectId.isValid(value))
      : [];
    if (!ids.length) {
      return sendError(res, 400, 'At least one sales lead id is required');
    }

    const filter = await buildSalesScopeFilter(req, { _id: { $in: ids } });
    const leads = await SalesLead.find(filter);
    if (!leads.length) {
      return sendError(res, 404, 'No sales leads found for this bulk action');
    }

    const update = {};
    if (typeof req.body.priority === 'string') {
      update.priority = normalizeLower(req.body.priority);
    }
    if (typeof req.body.pipelineStage === 'string') {
      update.pipelineStage = normalizeStageKey(req.body.pipelineStage);
    }
    if (typeof req.body.status === 'string') {
      update.status = normalizeLower(req.body.status);
    }
    if (req.body.assignedTo && mongoose.Types.ObjectId.isValid(req.body.assignedTo)) {
      update.assignedTo = req.body.assignedTo;
    }
    if (typeof req.body.desiredPlan === 'string') {
      update.desiredPlan = normalizeLower(req.body.desiredPlan);
    }
    if (typeof req.body.markUrgent !== 'undefined' && req.body.markUrgent === true) {
      update.priority = 'urgent';
    }

    if (!Object.keys(update).length) {
      return sendError(res, 400, 'No supported bulk update fields were provided');
    }

    update.updatedBy = req.user._id;
    await SalesLead.updateMany({ _id: { $in: leads.map((lead) => lead._id) } }, { $set: update });

    await Promise.all(
      leads.map((lead) =>
        createSalesActivity({
          companyId: req.companyId,
          salesLeadId: lead._id,
          createdBy: req.user._id,
          type: 'note',
          title: 'Bulk sales update applied',
          description: normalizeString(
            req.body.activityNote || 'Sales lookup bulk action applied.'
          ),
        })
      )
    );

    return sendSuccess(res, 200, 'Bulk sales update applied successfully', {
      updatedCount: leads.length,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to apply bulk sales update', error.message);
  }
};

exports.getLookupViews = async (req, res) => {
  try {
    const views = await SalesLookupView.find({
      companyId: req.companyId,
      userId: req.user._id,
    })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();
    return sendSuccess(res, 200, 'Sales lookup views loaded successfully', { views });
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales lookup views', error.message);
  }
};

exports.saveLookupView = async (req, res) => {
  try {
    if (!normalizeString(req.body.name)) {
      return sendError(res, 400, 'View name is required');
    }

    const view = await SalesLookupView.findOneAndUpdate(
      {
        companyId: req.companyId,
        userId: req.user._id,
        name: normalizeString(req.body.name),
      },
      {
        $set: {
          filters:
            req.body.filters && typeof req.body.filters === 'object' ? req.body.filters : {},
          isDefault: req.body.isDefault === true,
        },
        $setOnInsert: {
          companyId: req.companyId,
          userId: req.user._id,
          name: normalizeString(req.body.name),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    if (view.isDefault) {
      await SalesLookupView.updateMany(
        {
          companyId: req.companyId,
          userId: req.user._id,
          _id: { $ne: view._id },
        },
        { $set: { isDefault: false } }
      );
    }

    return sendSuccess(res, 200, 'Sales lookup view saved successfully', { view });
  } catch (error) {
    return sendError(res, 400, 'Failed to save sales lookup view', error.message);
  }
};

exports.exportLookup = async (req, res) => {
  try {
    const filter = await buildLeadQuery(req);
    const leads = await populateLeadUsers(SalesLead.find(filter)).sort({ updatedAt: -1 }).lean();
    const extraMap = await buildLeadSummaryExtras(
      req.companyId,
      leads.map((lead) => lead._id)
    );
    const rows = leads.map((lead) => {
      const extras = extraMap[String(lead._id)] || {};
      return [
        lead.companyName,
        lead.contactPerson,
        lead.email,
        lead.phone,
        lead.country,
        lead.teamSize,
        lead.source,
        lead.pipelineStage,
        lead.assignedTo?.name || '',
        lead.nextFollowupAt ? new Date(lead.nextFollowupAt).toISOString() : '',
        extras.latestDemo?.outcome || '',
        extras.latestProposal?.status || '',
        lead.estimatedDealValue,
        extras.opportunity?.probability || 0,
        lead.desiredPlan,
        lead.priority,
        lead.lastActivityAt ? new Date(lead.lastActivityAt).toISOString() : '',
        (lead.notes || '').replace(/"/g, '""'),
        lead.status,
      ]
        .map((cell) => `"${String(cell ?? '')}"`)
        .join(',');
    });

    const header = [
      'Company Name',
      'Contact Person',
      'Email',
      'Phone',
      'Country',
      'Team Size',
      'Source',
      'Current Stage',
      'Assigned Rep',
      'Next Follow-up',
      'Demo Status',
      'Proposal Status',
      'Estimated Deal Value',
      'Probability',
      'Desired Plan',
      'Priority',
      'Last Activity',
      'Notes',
      'Status',
    ].join(',');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="sales-lookup.csv"');
    res.status(200).send([header, ...rows].join('\n'));
  } catch (error) {
    return sendError(res, 500, 'Failed to export sales lookup', error.message);
  }
};

exports.listAccounts = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filters = [{ companyId: req.companyId }];

    if (req.query.onboardingStatus && req.query.onboardingStatus !== 'all') {
      filters.push({ onboardingStatus: normalizeLower(req.query.onboardingStatus) });
    }
    if (req.query.billingStatus && req.query.billingStatus !== 'all') {
      filters.push({ billingStatus: normalizeLower(req.query.billingStatus) });
    }

    const filter = filters.length === 1 ? filters[0] : { $and: filters };
    const [total, accounts] = await Promise.all([
      SalesAccount.countDocuments(filter),
      SalesAccount.find(filter)
        .populate('accountManagerId', 'name email role primaryRoleKey')
        .populate('onboardingManagerId', 'name email role primaryRoleKey')
        .populate('tenantId', 'name email')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const leadIds = accounts.map((account) => account.salesLeadId).filter(Boolean);
    const leads = await SalesLead.find({ _id: { $in: leadIds } })
      .populate('assignedTo', 'name email role primaryRoleKey')
      .lean();
    const leadMap = leads.reduce((accumulator, lead) => {
      accumulator[String(lead._id)] = lead;
      return accumulator;
    }, {});

    return sendSuccess(res, 200, 'Sales accounts loaded successfully', {
      accounts: accounts.map((account) => ({
        ...account,
        salesLead: leadMap[String(account.salesLeadId)] || null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch sales accounts', error.message);
  }
};

exports.getAccountDetail = async (req, res) => {
  try {
    const account = await SalesAccount.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    })
      .populate('accountManagerId', 'name email role primaryRoleKey')
      .populate('onboardingManagerId', 'name email role primaryRoleKey')
      .populate('tenantId', 'name email settings')
      .populate('proposalId')
      .populate('opportunityId')
      .lean();

    if (!account) {
      return sendError(res, 404, 'Sales account not found');
    }

    const lead = await SalesLead.findById(account.salesLeadId)
      .populate('assignedTo', 'name email role primaryRoleKey')
      .populate('ownerUserId', 'name email role primaryRoleKey')
      .lean();

    return sendSuccess(res, 200, 'Sales account loaded successfully', {
      account: {
        ...account,
        salesLead: lead || null,
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales account', error.message);
  }
};

exports.getAccountPrefill = async (req, res) => {
  try {
    const account = await SalesAccount.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    }).lean();
    if (!account) {
      return sendError(res, 404, 'Sales account not found');
    }

    const lead = await SalesLead.findById(account.salesLeadId).lean();
    if (!lead) {
      return sendError(res, 404, 'Related sales lead not found');
    }

    return sendSuccess(res, 200, 'Sales onboarding prefill loaded successfully', {
      salesAccount: account,
      prefill: {
        consultancy: {
          name: lead.companyName,
          email: lead.email,
          country: lead.country,
          website: '',
          description: lead.notes,
          currency: account.onboardingPayload?.consultancy?.currency || 'USD',
          timezone: 'UTC',
        },
        plan: {
          key: account.plan || lead.desiredPlan || '',
          status: 'active',
          billingCycle: 'monthly',
        },
        adminUser: {
          name: lead.contactPerson,
          email: lead.email,
          password: '',
          phone: lead.phone,
          countries: [],
        },
        onboardingProfile: {
          targetDestinationCountries:
            account.onboardingPayload?.onboardingProfile?.targetDestinationCountries ||
            (lead.targetCountriesServed || []).join(', '),
          serviceOfferings: 'Study Abroad, Visa Support',
          businessModel: lead.consultancyType || 'consultancy',
          teamSize: lead.teamSize || 5,
          rolesNeeded: '',
          workflowPreference: 'country_driven',
          followUpProcessStyle: 'balanced',
        },
        branding: {
          primaryColor: '#0f766e',
          secondaryColor: '#0f172a',
          accentColor: '#2dd4bf',
          fontFamily: 'DM Sans',
          logo: '',
          supportEmail: lead.email,
        },
        branches: [
          {
            name: 'Head Office',
            code: 'HO',
            city: lead.city || '',
            country: lead.country || '',
            email: lead.email || '',
            contactNumber: lead.phone || '',
            visibility: 'tenant',
          },
        ],
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load sales onboarding prefill', error.message);
  }
};

exports.linkAccountToTenant = async (req, res) => {
  try {
    const account = await SalesAccount.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    });
    if (!account) {
      return sendError(res, 404, 'Sales account not found');
    }

    const tenant = await Company.findById(req.body.tenantId).lean();
    if (!tenant) {
      return sendError(res, 404, 'Tenant not found');
    }

    account.tenantId = tenant._id;
    account.onboardingStatus = req.body.onboardingStatus || 'tenant_created';
    account.billingStatus = req.body.billingStatus || account.billingStatus || 'pending_setup';
    account.updatedBy = req.user._id;
    await account.save();

    if (
      account.createInitialInvoice &&
      !account.tenantBillingInvoiceId &&
      Number(account.contractValue || 0) > 0
    ) {
      const created = await createTenantBillingInvoice({
        companyId: tenant._id,
        payload: {
          amount: account.contractValue,
          currency: account.onboardingPayload?.consultancy?.currency || 'USD',
          dueDate:
            normalizeDate(req.body.invoiceDueDate) ||
            new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          notes: `Initial SaaS onboarding invoice from sales deal ${account.salesLeadId}`,
          planKey: account.plan,
          planName: account.plan,
          billingPeriodLabel: 'Initial onboarding invoice',
        },
        actorUserId: req.user._id,
      });
      account.tenantBillingInvoiceId = created.invoice._id;
      account.billingStatus = created.invoice.status === 'paid' ? 'active' : 'invoice_pending';
      await account.save();
    }

    await createSalesActivity({
      companyId: req.companyId,
      salesLeadId: account.salesLeadId,
      createdBy: req.user._id,
      type: 'billing',
      title: 'Tenant linked to won deal',
      description: `${tenant.name} linked to sales account.`,
      outcome: account.onboardingStatus,
      metadata: {
        tenantId: tenant._id,
      },
    });

    return sendSuccess(res, 200, 'Sales account linked to tenant successfully', {
      account,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to link sales account to tenant', error.message);
  }
};

exports.runReminderSweep = async (req, res) => {
  try {
    const summary = await runSalesReminderSweep(req.companyId);
    return sendSuccess(res, 200, 'Sales reminder sweep completed successfully', { summary });
  } catch (error) {
    return sendError(res, 500, 'Failed to run sales reminder sweep', error.message);
  }
};
