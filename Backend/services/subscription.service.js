const Company = require('../models/Company');
const Branch = require('../models/Branch');
const Subscription = require('../models/Subscription');
const User = require('../models/User');
const Lead = require('../models/Lead');
const Applicant = require('../models/Applicant');
const BillingPlanConfig = require('../models/BillingPlanConfig');

const BASE_SUBSCRIPTION_CACHE_TTL_MS = 60 * 1000;
const SUBSCRIPTION_USAGE_CACHE_TTL_MS = 30 * 1000;
const BILLING_PLAN_CACHE_TTL_MS = 5 * 60 * 1000;

const baseSubscriptionCache = new Map();
const usageSnapshotCache = new Map();
const billingPlanCache = new Map();

const DEFAULT_PLAN_FEATURES = {
  transfers: true,
  commissions: true,
  reports: true,
  bulkImports: false,
  advancedWorkflows: false,
  notifications: true,
  customBranding: false,
  automations: false,
  publicForms: true,
  websiteIntegration: true,
  qrForms: false,
  billing: true,
  stripeReady: false,
  aiSetupAssistant: false,
  premiumAnalytics: false,
};

const PLAN_CONFIG = {
  starter: {
    key: 'starter',
    name: 'Starter',
    description: 'Entry-level CRM + ERP for smaller consultancies.',
    priceMonthly: 79,
    priceYearly: 790,
    userLimit: 10,
    branchLimit: 2,
    storageLimitGb: 5,
    documentLimit: 500,
    leadLimitMonthly: 500,
    applicationLimitMonthly: 200,
    trialEligible: true,
    trialDays: 14,
    featureAccess: {
      ...DEFAULT_PLAN_FEATURES,
    },
  },
  growth: {
    key: 'growth',
    name: 'Growth',
    description: 'Operational automation, workflows, branding, and imports for scaling teams.',
    priceMonthly: 199,
    priceYearly: 1990,
    userLimit: 35,
    branchLimit: 8,
    storageLimitGb: 25,
    documentLimit: 5000,
    leadLimitMonthly: 4000,
    applicationLimitMonthly: 1500,
    trialEligible: true,
    trialDays: 21,
    featureAccess: {
      ...DEFAULT_PLAN_FEATURES,
      bulkImports: true,
      advancedWorkflows: true,
      customBranding: true,
      automations: true,
      qrForms: true,
      stripeReady: true,
      aiSetupAssistant: true,
      premiumAnalytics: true,
    },
  },
  enterprise: {
    key: 'enterprise',
    name: 'Enterprise',
    description: 'Full multi-branch, branded, workflow-rich SaaS for enterprise consultancies.',
    priceMonthly: 499,
    priceYearly: 4990,
    userLimit: 250,
    branchLimit: 50,
    storageLimitGb: 100,
    documentLimit: 50000,
    leadLimitMonthly: 25000,
    applicationLimitMonthly: 10000,
    trialEligible: true,
    trialDays: 30,
    featureAccess: {
      ...DEFAULT_PLAN_FEATURES,
      bulkImports: true,
      advancedWorkflows: true,
      customBranding: true,
      automations: true,
      qrForms: true,
      stripeReady: true,
      aiSetupAssistant: true,
      premiumAnalytics: true,
    },
  },
};

const PLAN_LIMIT_FIELD_MAP = {
  users: 'userLimit',
  branches: 'branchLimit',
  leads: 'leadLimitMonthly',
  applications: 'applicationLimitMonthly',
  documents: 'documentLimit',
  storage: 'storageLimitGb',
};

const toCacheKey = (value) => String(value || '');

const toPlainObject = (value) =>
  value?.toObject ? value.toObject() : value ? { ...value } : null;

const pruneCache = (cache) => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (!entry || entry.expiresAt <= now) {
      cache.delete(key);
    }
  }
};

const clearSubscriptionCache = (companyId) => {
  const cacheKey = toCacheKey(companyId);
  baseSubscriptionCache.delete(cacheKey);
  usageSnapshotCache.delete(cacheKey);
};

const clearBillingPlanCache = (planKey = null) => {
  if (!planKey) {
    billingPlanCache.clear();
    return;
  }

  billingPlanCache.delete(normalizePlanKey(planKey));
};

const normalizePlanKey = (plan = 'starter') => {
  const raw = String(plan || 'starter').trim().toLowerCase();
  if (raw === 'professional' || raw === 'small') {
    return 'growth';
  }
  if (raw === 'free') {
    return 'starter';
  }
  return PLAN_CONFIG[raw] ? raw : 'starter';
};

const buildPlanConfig = (plan = {}) => {
  const key = normalizePlanKey(plan.key || plan.name || 'starter');
  const fallback = PLAN_CONFIG[key] || PLAN_CONFIG.starter;

  return {
    ...fallback,
    ...plan,
    key,
    storageLimitGb: Number(plan.storageLimitGb ?? fallback.storageLimitGb ?? 0),
    documentLimit: Number(plan.documentLimit ?? fallback.documentLimit ?? 0),
    leadLimitMonthly: Number(plan.leadLimitMonthly ?? fallback.leadLimitMonthly ?? 0),
    applicationLimitMonthly: Number(
      plan.applicationLimitMonthly ?? fallback.applicationLimitMonthly ?? 0
    ),
    priceMonthly: Number(plan.priceMonthly ?? fallback.priceMonthly ?? 0),
    priceYearly: Number(plan.priceYearly ?? fallback.priceYearly ?? 0),
    userLimit: Number(plan.userLimit ?? fallback.userLimit ?? 0),
    branchLimit: Number(plan.branchLimit ?? fallback.branchLimit ?? 0),
    trialEligible: plan.trialEligible !== false,
    trialDays: Number(plan.trialDays ?? fallback.trialDays ?? 0),
    featureAccess: {
      ...DEFAULT_PLAN_FEATURES,
      ...(fallback.featureAccess || {}),
      ...(plan.featureAccess || {}),
    },
  };
};

const getPlanConfig = (plan = 'starter') => buildPlanConfig(PLAN_CONFIG[normalizePlanKey(plan)]);

const getBillingPlanConfig = async (plan = 'starter', { forceRefresh = false } = {}) => {
  const key = normalizePlanKey(plan);
  const cached = billingPlanCache.get(key);

  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const storedPlan = await BillingPlanConfig.findOne({ key, isActive: true }).lean();
  const value = storedPlan ? buildPlanConfig(storedPlan) : getPlanConfig(key);

  if (billingPlanCache.size > 50) {
    pruneCache(billingPlanCache);
  }

  billingPlanCache.set(key, {
    value,
    expiresAt: Date.now() + BILLING_PLAN_CACHE_TTL_MS,
  });

  return value;
};

const mergeSubscriptionWithPlan = (subscription, planConfig) => {
  const base = toPlainObject(subscription) || {};
  const resolvedPlan = buildPlanConfig({
    ...(planConfig || {}),
    key: planConfig?.key || base.plan || 'starter',
  });

  return {
    ...base,
    plan: resolvedPlan.key,
    userLimit: Number(base.userLimit ?? resolvedPlan.userLimit ?? 0),
    branchLimit: Number(base.branchLimit ?? resolvedPlan.branchLimit ?? 0),
    storageLimitGb: Number(base.storageLimitGb ?? resolvedPlan.storageLimitGb ?? 0),
    documentLimit: Number(base.documentLimit ?? resolvedPlan.documentLimit ?? 0),
    leadLimitMonthly: Number(base.leadLimitMonthly ?? resolvedPlan.leadLimitMonthly ?? 0),
    applicationLimitMonthly: Number(
      base.applicationLimitMonthly ?? resolvedPlan.applicationLimitMonthly ?? 0
    ),
    paymentStatus: base.paymentStatus || (base.status === 'active' ? 'paid' : 'pending'),
    trialStartedAt: base.trialStartedAt || null,
    trialEndsAt: base.trialEndsAt || null,
    renewalDate: base.renewalDate || base.currentPeriodEnd || base.nextInvoiceDate || null,
    featureAccess: {
      ...resolvedPlan.featureAccess,
      ...(base.featureAccess || {}),
    },
    planConfig: resolvedPlan,
  };
};

const getPeriodEndFromCycle = (billingCycle, startDate = new Date()) => {
  const nextDate = new Date(startDate);
  if (String(billingCycle || 'monthly').toLowerCase() === 'yearly') {
    nextDate.setFullYear(nextDate.getFullYear() + 1);
  } else {
    nextDate.setMonth(nextDate.getMonth() + 1);
  }
  return nextDate;
};

const ensureTenantSubscription = async (companyId) => {
  let subscription = await Subscription.findOne({ companyId });
  if (subscription) {
    return subscription;
  }

  const company = await Company.findById(companyId).lean();
  const plan = normalizePlanKey(company?.subscription?.plan || 'starter');
  const planConfig = await getBillingPlanConfig(plan);
  const status =
    company?.subscription?.status === 'suspended'
      ? 'inactive'
      : company?.subscription?.status || 'trial';
  const billingCycle = 'monthly';
  const currentPeriodStart = company?.subscription?.startDate || new Date();
  const trialStartedAt = status === 'trial' ? currentPeriodStart : null;
  const trialEndsAt =
    status === 'trial' && planConfig.trialDays
      ? new Date(
        new Date(currentPeriodStart).getTime() + planConfig.trialDays * 24 * 60 * 60 * 1000
      )
      : null;

  subscription = await Subscription.create({
    companyId,
    plan,
    userLimit: company?.limits?.maxUsers || planConfig.userLimit,
    branchLimit: company?.subscription?.plan === 'enterprise' ? 50 : planConfig.branchLimit,
    storageLimitGb: planConfig.storageLimitGb,
    documentLimit: planConfig.documentLimit,
    leadLimitMonthly: planConfig.leadLimitMonthly,
    applicationLimitMonthly: planConfig.applicationLimitMonthly,
    status,
    paymentStatus: status === 'active' ? 'paid' : 'pending',
    billingCycle,
    featureAccess: {
      ...planConfig.featureAccess,
    },
    provider: 'manual',
    trialStartedAt,
    trialEndsAt,
    currentPeriodStart,
    currentPeriodEnd:
      company?.subscription?.renewalDate || getPeriodEndFromCycle(billingCycle, currentPeriodStart),
    renewalDate: company?.subscription?.renewalDate || null,
    nextInvoiceDate:
      company?.subscription?.nextBillingDate || company?.subscription?.renewalDate || null,
  });

  return subscription;
};

const getBaseSubscription = async (companyId, { forceRefresh = false } = {}) => {
  const cacheKey = toCacheKey(companyId);
  const cached = baseSubscriptionCache.get(cacheKey);

  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const subscriptionRecord = await ensureTenantSubscription(companyId);
  const planConfig = await getBillingPlanConfig(subscriptionRecord?.plan || 'starter', {
    forceRefresh,
  });
  const nextValue = {
    ...mergeSubscriptionWithPlan(subscriptionRecord, planConfig),
    companyId: subscriptionRecord?.companyId || companyId,
  };

  if (baseSubscriptionCache.size > 200) {
    pruneCache(baseSubscriptionCache);
  }

  baseSubscriptionCache.set(cacheKey, {
    value: nextValue,
    expiresAt: Date.now() + BASE_SUBSCRIPTION_CACHE_TTL_MS,
  });

  return nextValue;
};

const getMonthStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
};

const getSubscriptionUsageSnapshot = async (companyId, { forceRefresh = false } = {}) => {
  const cacheKey = toCacheKey(companyId);
  const cached = usageSnapshotCache.get(cacheKey);

  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const monthStart = getMonthStart();
  const [activeUsers, branches, leadsThisMonth, applicationsThisMonth] = await Promise.all([
    User.countDocuments({ companyId, isActive: true, deletedAt: null }),
    Branch.countDocuments({ companyId, deletedAt: null, isActive: true }),
    Lead.countDocuments({ companyId, deletedAt: null, createdAt: { $gte: monthStart } }),
    Applicant.countDocuments({ companyId, deletedAt: null, createdAt: { $gte: monthStart } }),
  ]);

  const usage = {
    activeUsers,
    branches,
    leadsThisMonth,
    applicationsThisMonth,
    documentsCount: 0,
    storageUsedGb: 0,
  };

  if (usageSnapshotCache.size > 200) {
    pruneCache(usageSnapshotCache);
  }

  usageSnapshotCache.set(cacheKey, {
    value: usage,
    expiresAt: Date.now() + SUBSCRIPTION_USAGE_CACHE_TTL_MS,
  });

  return usage;
};

const buildLimitStatus = (subscription = {}) => {
  const usage = subscription.usage || {};

  const items = [
    ['users', 'activeUsers'],
    ['branches', 'branches'],
    ['leads', 'leadsThisMonth'],
    ['applications', 'applicationsThisMonth'],
    ['documents', 'documentsCount'],
    ['storage', 'storageUsedGb'],
  ].map(([limitKey, usageKey]) => {
    const limitField = PLAN_LIMIT_FIELD_MAP[limitKey];
    const limit = Number(subscription?.[limitField] || 0);
    const used = Number(usage?.[usageKey] || 0);
    const ratio = limit > 0 ? used / limit : 0;

    return {
      key: limitKey,
      limit,
      used,
      ratio,
      remaining: limit > 0 ? Math.max(0, limit - used) : null,
      isNearLimit: limit > 0 && ratio >= 0.8,
      isOverLimit: limit > 0 && used >= limit,
    };
  });

  return {
    items,
    warnings: items
      .filter((item) => item.isNearLimit || item.isOverLimit)
      .map((item) => ({
        key: item.key,
        severity: item.isOverLimit ? 'critical' : 'warning',
        message: item.isOverLimit
          ? `${item.key} limit reached`
          : `${item.key} usage is nearing the plan limit`,
      })),
  };
};

const getEffectiveSubscription = async (
  companyId,
  { includeUsage = true, forceRefresh = false } = {}
) => {
  const subscription = await getBaseSubscription(companyId, { forceRefresh });
  const nextSubscription = { ...subscription };

  if (includeUsage) {
    const usage = await getSubscriptionUsageSnapshot(companyId, { forceRefresh });
    nextSubscription.usage = {
      ...(subscription?.usage || {}),
      ...usage,
    };
  }

  nextSubscription.limitStatus = buildLimitStatus(nextSubscription);
  return nextSubscription;
};

const isSubscriptionActive = (subscription) =>
  ['trial', 'active'].includes(String(subscription?.status || '').toLowerCase());

const hasFeatureAccess = (subscription, featureKey) => {
  if (!featureKey) {
    return false;
  }

  const subscriptionFeatures = subscription?.featureAccess || {};
  if (Object.prototype.hasOwnProperty.call(subscriptionFeatures, featureKey)) {
    return Boolean(subscriptionFeatures[featureKey]);
  }

  return Boolean(subscription?.planConfig?.featureAccess?.[featureKey]);
};

const getUsageValueForLimit = (subscription, limitKey) => {
  if (limitKey === 'users') {
    return Number(subscription?.usage?.activeUsers || 0);
  }
  if (limitKey === 'branches') {
    return Number(subscription?.usage?.branches || 0);
  }
  if (limitKey === 'leads') {
    return Number(subscription?.usage?.leadsThisMonth || 0);
  }
  if (limitKey === 'applications') {
    return Number(subscription?.usage?.applicationsThisMonth || 0);
  }
  if (limitKey === 'documents') {
    return Number(subscription?.usage?.documentsCount || 0);
  }
  if (limitKey === 'storage') {
    return Number(subscription?.usage?.storageUsedGb || 0);
  }
  return 0;
};

const isWithinLimit = async (companyId, limitKey) => {
  const subscription = await getEffectiveSubscription(companyId, {
    includeUsage: true,
    forceRefresh: true,
  });

  const limitField = PLAN_LIMIT_FIELD_MAP[limitKey];
  if (!limitField) {
    return true;
  }

  const limitValue = Number(subscription?.[limitField] || 0);
  if (!limitValue) {
    return true;
  }

  return getUsageValueForLimit(subscription, limitKey) < limitValue;
};

module.exports = {
  PLAN_CONFIG,
  clearBillingPlanCache,
  clearSubscriptionCache,
  ensureTenantSubscription,
  getEffectiveSubscription,
  getPlanConfig,
  getBillingPlanConfig,
  hasFeatureAccess,
  isSubscriptionActive,
  isWithinLimit,
  buildLimitStatus,
  normalizePlanKey,
};
