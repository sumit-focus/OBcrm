const Company = require('../models/Company');
const Template = require('../models/Template');
const DashboardConfig = require('../models/DashboardConfig');
const Subscription = require('../models/Subscription');
const BillingPlanConfig = require('../models/BillingPlanConfig');
const { getBillingPlanFallback } = require('./superAdminConfig.service');
const { clearSubscriptionCache } = require('./subscription.service');

const DEFAULT_PROVIDER = 'heuristic_local';

const normalizeArray = (value = []) =>
  Array.isArray(value)
    ? value.map((item) => String(item || '').trim()).filter(Boolean)
    : String(value || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const slugify = (value, fallback = 'item') =>
  String(value || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || fallback;

const deriveBusinessSignals = ({ consultancy = {}, onboardingProfile = {}, branches = [] }) => {
  const destinationCountries = normalizeArray(
    onboardingProfile.targetDestinationCountries || onboardingProfile.destinationCountries
  );
  const serviceOfferings = normalizeArray(onboardingProfile.serviceOfferings);
  const requestedRoles = normalizeArray(onboardingProfile.rolesNeeded);
  const branchCount =
    branches.filter((branch) => branch?.name).length || normalizeNumber(onboardingProfile.branchCount, 0);
  const teamSize = normalizeNumber(onboardingProfile.teamSize, requestedRoles.length || 5);
  const businessModel = String(
    onboardingProfile.businessModel ||
      (serviceOfferings.some((item) => /ielts|pte|test/i.test(item)) ? 'test_prep' : 'consultancy')
  )
    .trim()
    .toLowerCase();

  return {
    branchCount,
    businessModel,
    destinationCountries,
    followUpStyle: String(onboardingProfile.followUpProcessStyle || 'balanced').trim().toLowerCase(),
    workflowPreference: String(onboardingProfile.workflowPreference || 'country_driven')
      .trim()
      .toLowerCase(),
    serviceOfferings,
    requestedRoles,
    teamSize,
    region: String(onboardingProfile.region || consultancy.country || '').trim(),
  };
};

const scoreTemplate = (template, signals) => {
  let score = 0;
  const countries = normalizeArray(template?.countries);
  const tags = normalizeArray(template?.tags);
  const category = String(template?.category || '').toLowerCase();

  countries.forEach((country) => {
    if (signals.destinationCountries.includes(country)) {
      score += 6;
    }
  });

  if (signals.businessModel === 'test_prep' && category === 'test_prep') {
    score += 9;
  }
  if (signals.branchCount >= 3 && category === 'global') {
    score += 5;
  }
  if (signals.destinationCountries.length > 1 && category === 'regional') {
    score += 3;
  }
  if (signals.serviceOfferings.some((item) => /visa/i.test(item)) && tags.includes('visa')) {
    score += 4;
  }
  if (signals.region && countries.includes(signals.region)) {
    score += 4;
  }

  return score;
};

const choosePlanKey = (signals) => {
  if (signals.branchCount >= 5 || signals.teamSize >= 40) {
    return 'enterprise';
  }

  if (
    signals.branchCount >= 2 ||
    signals.teamSize >= 10 ||
    signals.destinationCountries.length >= 3 ||
    signals.serviceOfferings.some((item) => /visa|study abroad|immigration/i.test(item))
  ) {
    return 'growth';
  }

  return 'starter';
};

const buildRecommendedRoles = (signals) => {
  const defaults = [
    'head_office_admin',
    'counselor',
    'frontdesk',
    'application_officer',
  ];

  if (signals.serviceOfferings.some((item) => /finance|invoice|commission/i.test(item))) {
    defaults.push('accountant');
  }
  if (signals.teamSize >= 8 || signals.branchCount >= 2) {
    defaults.push('branch_manager');
  }
  if (signals.followUpStyle.includes('intensive')) {
    defaults.push('follow_up_team');
  }

  const requested = signals.requestedRoles.map((item) => slugify(item));
  const merged = [...new Set([...defaults, ...requested])];

  return merged.map((roleKey) => ({
    roleKey,
    reason:
      roleKey === 'head_office_admin'
        ? 'Owns tenant-wide configuration and approvals.'
        : roleKey === 'branch_manager'
          ? 'Useful for multi-branch oversight and workload balancing.'
          : roleKey === 'follow_up_team'
            ? 'Supports higher-touch lead nurturing and reminder queues.'
            : 'Recommended for the selected operating model.',
  }));
};

const buildRecommendedWorkflows = (template, signals) => {
  const workflows = Array.isArray(template?.configuration?.workflows)
    ? template.configuration.workflows
    : [];

  if (workflows.length) {
    return workflows.slice(0, 4).map((workflow) => ({
      country: workflow.country,
      leadStages: workflow.leadStages || [],
      applicationStages: workflow.applicationStages || [],
      followUpRules: workflow.followUpRules || {},
    }));
  }

  const countries = signals.destinationCountries.length
    ? signals.destinationCountries
    : [signals.region || 'Global'];

  return countries.slice(0, 4).map((country) => ({
    country,
    leadStages:
      signals.businessModel === 'test_prep'
        ? ['Enquiry', 'Class Demo', 'Enrollment', 'Active Student']
        : ['Enquiry', 'Counselling', 'Documents', 'Application', 'Visa'],
    applicationStages:
      signals.businessModel === 'test_prep'
        ? ['Draft', 'Confirmed', 'Completed']
        : ['Draft', 'Submitted', 'Offer', 'Visa', 'Completed'],
    followUpRules: {
      initialHours: signals.followUpStyle === 'intensive' ? 2 : 6,
      recurringHours: signals.followUpStyle === 'intensive' ? 24 : 48,
      overdueReminderHours: 24,
    },
  }));
};

const buildFeatureAccess = (planConfig, template) => ({
  ...(planConfig?.featureAccess || {}),
  ...((template?.configuration?.featureFlags || {})),
  aiSetupAssistant: true,
});

const buildDashboardWidgets = (signals, template) => {
  const templateWidgets = Array.isArray(template?.configuration?.dashboard?.widgets)
    ? template.configuration.dashboard.widgets
    : [];

  const baseWidgets = templateWidgets.length
    ? templateWidgets
    : [
      { key: 'total_leads', title: 'Lead Intake', module: 'leads', type: 'metric' },
      { key: 'active_followups', title: 'Follow-up Queue', module: 'followups', type: 'metric' },
      { key: 'stage_funnel', title: 'Pipeline Funnel', module: 'reports', type: 'chart' },
      { key: 'recent_activity', title: 'Recent Activity', module: 'reports', type: 'feed' },
    ];

  if (signals.businessModel === 'test_prep') {
    baseWidgets.push({
      key: 'student_conversion',
      title: 'Student Conversion',
      module: 'students',
      type: 'metric',
    });
  } else {
    baseWidgets.push({
      key: 'application_pipeline',
      title: 'Applications',
      module: 'applications',
      type: 'table',
    });
  }

  if (signals.branchCount >= 2) {
    baseWidgets.push({
      key: 'branch_workload',
      title: 'Branch Workload',
      module: 'reports',
      type: 'chart',
    });
  }

  if (signals.teamSize >= 8) {
    baseWidgets.push({
      key: 'team_followup_completion',
      title: 'Team Follow-up Completion',
      module: 'reports',
      type: 'table',
    });
  }

  return [...new Map(baseWidgets.map((widget) => [widget.key, widget])).values()].slice(0, 8);
};

const buildQuickActions = (signals) => {
  const actions = ['add_lead', 'assign_lead', 'create_follow_up', 'create_student'];

  if (signals.businessModel !== 'test_prep') {
    actions.push('create_applicant');
  }
  if (signals.branchCount >= 2 || signals.teamSize >= 8) {
    actions.push('manage_users');
  }
  if (signals.workflowPreference.includes('country')) {
    actions.push('workflow_settings');
  }

  return [...new Set(actions)];
};

const buildDashboardConfig = ({ recommendation, companyName, actorUserId = null }) => ({
  name: `${companyName} Dashboard`,
  widgets: recommendation.dashboard.widgets,
  navigation: recommendation.dashboard.navigation,
  filters: recommendation.dashboard.filters,
  isActive: true,
  updatedBy: actorUserId,
  metadata: {
    source: 'ai_assisted_onboarding',
    generatedAt: new Date(),
    quickActions: recommendation.quickActions,
    priorities: recommendation.dashboard.kpiPriorities,
  },
});

const buildHeuristicRecommendation = async ({
  consultancy = {},
  branches = [],
  onboardingProfile = {},
  templateKey = '',
}) => {
  const signals = deriveBusinessSignals({ consultancy, onboardingProfile, branches });
  const templates = await Template.find({ status: 'active' }).lean();
  const billingPlans = await BillingPlanConfig.find({ isActive: true }).lean();
  const normalizedTemplateKey = slugify(templateKey || '', '');

  const recommendedTemplate =
    templates.find((template) => template.key === normalizedTemplateKey) ||
    [...templates].sort((left, right) => scoreTemplate(right, signals) - scoreTemplate(left, signals))[0] ||
    null;

  const recommendedPlanKey = choosePlanKey(signals);
  const recommendedPlan =
    billingPlans.find((plan) => plan.key === recommendedPlanKey) ||
    getBillingPlanFallback(recommendedPlanKey);

  const recommendedRoles = buildRecommendedRoles(signals);
  const workflowRecommendations = buildRecommendedWorkflows(recommendedTemplate, signals);
  const featureAccess = buildFeatureAccess(recommendedPlan, recommendedTemplate);
  const widgets = buildDashboardWidgets(signals, recommendedTemplate);
  const quickActions = buildQuickActions(signals);

  return {
    provider: DEFAULT_PROVIDER,
    confidence:
      recommendedTemplate && recommendedTemplate.key === templateKey
        ? 'high'
        : recommendedTemplate
          ? 'medium'
          : 'low',
    summary: `Recommended ${recommendedPlan.name || recommendedPlan.key} with ${
      recommendedTemplate?.name || 'a custom operating setup'
    } for ${signals.teamSize || 0} team members across ${signals.branchCount || 1} branch workflows.`,
    plan: {
      key: recommendedPlan.key,
      name: recommendedPlan.name,
      priceMonthly: recommendedPlan.priceMonthly || 0,
      priceYearly: recommendedPlan.priceYearly || 0,
      rationale:
        recommendedPlan.key === 'enterprise'
          ? 'High team/branch volume suggests enterprise controls and scale limits.'
          : recommendedPlan.key === 'growth'
            ? 'Automation, workflow depth, or team size suggests the growth tier.'
            : 'Lean operations fit the starter tier with room to scale later.',
    },
    template: recommendedTemplate
      ? {
        key: recommendedTemplate.key,
        name: recommendedTemplate.name,
        rationale: 'Best template match based on destination countries, business model, and services.',
      }
      : null,
    roles: recommendedRoles,
    workflows: workflowRecommendations,
    featureAccess,
    quickActions,
    dashboard: {
      kpiPriorities:
        signals.businessModel === 'test_prep'
          ? ['leads', 'follow_ups', 'students', 'classes']
          : ['leads', 'follow_ups', 'applications', 'students'],
      widgets,
      navigation: [
        { key: 'dashboard', label: 'Dashboard' },
        { key: 'leads', label: 'Leads' },
        { key: 'followups', label: 'Follow-ups' },
        ...(signals.businessModel === 'test_prep'
          ? [{ key: 'students', label: 'Students' }]
          : [{ key: 'applications', label: 'Applications' }]),
      ],
      filters: {
        branchVisibility: signals.branchCount >= 2 ? 'branch_rollup' : 'tenant',
        showAssignedOnlyByDefault: false,
      },
    },
    notifications: {
      cadence:
        signals.followUpStyle === 'intensive'
          ? 'daily'
          : signals.followUpStyle === 'balanced'
            ? 'weekday'
            : 'custom',
      reminders: {
        overdue: true,
        dailyDigest: true,
        ownerEscalation: signals.teamSize >= 10,
      },
    },
    branchStructure: {
      recommendation:
        signals.branchCount >= 2
          ? 'Use head office + branch workload monitoring with role-aware branch visibility.'
          : 'Single-branch setup is sufficient; keep defaults simple until volume grows.',
      suggestedBranchCount: Math.max(signals.branchCount || 1, 1),
    },
    metadata: {
      businessSignals: signals,
      templateOptions: templates.slice(0, 6).map((template) => ({
        key: template.key,
        name: template.name,
      })),
    },
  };
};

const getTenantSetupRecommendations = async (payload, { provider = DEFAULT_PROVIDER } = {}) => {
  if (provider !== DEFAULT_PROVIDER) {
    return buildHeuristicRecommendation(payload);
  }

  return buildHeuristicRecommendation(payload);
};

const applyTenantSetupRecommendation = async ({
  companyId,
  recommendation,
  actorUserId = null,
}) => {
  if (!companyId || !recommendation) {
    return null;
  }

  const [company, subscription] = await Promise.all([
    Company.findById(companyId),
    Subscription.findOne({ companyId }),
  ]);

  if (!company || !subscription) {
    return null;
  }

  subscription.featureAccess = {
    ...(subscription.featureAccess?.toObject
      ? subscription.featureAccess.toObject()
      : subscription.featureAccess || {}),
    ...(recommendation.featureAccess || {}),
  };
  await subscription.save();
  clearSubscriptionCache(companyId);

  const dashboardPayload = buildDashboardConfig({
    recommendation,
    companyName: company.name,
    actorUserId,
  });

  const dashboardConfig = await DashboardConfig.findOneAndUpdate(
    { companyId, scope: 'tenant', key: 'default_tenant_dashboard' },
    {
      $set: dashboardPayload,
      $setOnInsert: {
        companyId,
        scope: 'tenant',
        key: 'default_tenant_dashboard',
        createdBy: actorUserId,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  company.metadata = {
    ...(company.metadata || {}),
    aiSetup: {
      provider: recommendation.provider || DEFAULT_PROVIDER,
      summary: recommendation.summary || '',
      acceptedAt: new Date(),
      planKey: recommendation?.plan?.key || null,
      templateKey: recommendation?.template?.key || null,
      quickActions: recommendation.quickActions || [],
    },
  };
  await company.save();

  return dashboardConfig;
};

module.exports = {
  applyTenantSetupRecommendation,
  buildDashboardConfig,
  getTenantSetupRecommendations,
};
