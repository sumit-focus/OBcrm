const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Company = require('../models/Company');
const Subscription = require('../models/Subscription');
const Branch = require('../models/Branch');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const AutomationLog = require('../models/AutomationLog');
const CountryWorkflow = require('../models/CountryWorkflow');
const PublicLeadForm = require('../models/PublicLeadForm');
const QRCode = require('../models/QRCode');
const WebsiteIntegrationSetting = require('../models/WebsiteIntegrationSetting');
const AutomationRule = require('../models/AutomationRule');
const Template = require('../models/Template');
const BillingPlanConfig = require('../models/BillingPlanConfig');
const BillingProfile = require('../models/BillingProfile');
const NotificationTemplate = require('../models/NotificationTemplate');
const DashboardConfig = require('../models/DashboardConfig');
const AssignmentRuleConfig = require('../models/AssignmentRuleConfig');
const SalesAccount = require('../models/SalesAccount');
const TenantBillingInvoice = require('../models/TenantBillingInvoice');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { buildEffectiveAccess } = require('../services/accessControl.service');
const {
  DEFAULT_IMPERSONATION_MAX_AGE_MS,
  setAuthSessionCookie,
} = require('../src/modules/auth/auth.cookie');
const { ensureCompanySaaSSetup } = require('../services/tenantProvisioning.service');
const {
  clearBillingPlanCache,
  clearSubscriptionCache,
  getBillingPlanConfig,
  getEffectiveSubscription,
} = require('../services/subscription.service');
const { clearAuthContextCache } = require('../middleware/AuthMiddleware');
const {
  normalizeKey,
  ensureControlPlaneSeedData,
  applyTemplateToTenant,
  getBillingPlanFallback,
} = require('../services/superAdminConfig.service');
const {
  applyTenantSetupRecommendation,
  getTenantSetupRecommendations,
} = require('../services/tenantSetupRecommendation.service');
const {
  buildInvoiceSummary,
  createTenantBillingInvoice,
  getTenantBillingInvoices,
  updateTenantBillingInvoice,
} = require('../services/tenantBilling.service');
const { applyTenantOnboardingConfiguration } = require('../services/tenantOnboarding.service');
const {
  buildTemporaryPassword,
  getLatestTenantAdminInvite,
  issueTenantAdminInvite,
  resendTenantAdminInvite,
} = require('../services/tenantAdminInvite.service');
const {
  getWorkspaceRedirectPath,
  isPlatformOwnerRole,
  isPlatformWorkspaceRole,
  resolveWorkspaceZone,
} = require('../utils/workspaceRoles');

const JWT_SECRET = process.env.JWT_SECRET;
const PLATFORM_TEAM_ROLES = ['super_admin', 'super_admin_manager'];
const PLATFORM_PRIMARY_ROLE_KEYS = [
  'super_admin',
  'super_admin_manager',
  'sales_manager',
  'sales_rep',
  'onboarding_manager',
  'account_manager',
];

const normalizePlatformPrimaryRoleKey = (value) => {
  const normalizedValue = String(value || 'super_admin_manager')
    .trim()
    .toLowerCase();

  if (normalizedValue === 'super_admin') {
    return 'super_admin';
  }

  return PLATFORM_PRIMARY_ROLE_KEYS.includes(normalizedValue)
    ? normalizedValue
    : 'super_admin_manager';
};

const resolvePlatformStoredRole = (primaryRoleKey) =>
  primaryRoleKey === 'super_admin' ? 'super_admin' : 'super_admin_manager';

const normalizeStatus = (company, subscription) => {
  if (!company?.isActive || company?.isPaused || subscription?.status === 'inactive') {
    return 'suspended';
  }
  if (subscription?.status === 'past_due') {
    return 'past_due';
  }
  if (subscription?.status === 'trial') {
    return 'trial';
  }
  return 'active';
};

const getTenantWarnings = ({
  company,
  subscription,
  workflowCount,
  publicFormCount,
  integrationCount,
}) => {
  const warnings = [];

  if (!company?.owner) {
    warnings.push('No primary tenant owner assigned.');
  }
  if (!company?.headOfficeBranchId) {
    warnings.push('Head office branch is missing.');
  }
  if (subscription?.status === 'past_due') {
    warnings.push('Billing is past due.');
  }
  if (subscription?.status === 'inactive') {
    warnings.push('Subscription is inactive.');
  }
  if (!workflowCount) {
    warnings.push('No country workflows configured.');
  }
  if (!publicFormCount) {
    warnings.push('Public lead capture is not configured.');
  }
  if (!integrationCount) {
    warnings.push('No integrations are enabled.');
  }
  if (!company?.settings?.logo) {
    warnings.push('Tenant branding logo is missing.');
  }

  return warnings;
};

const buildHealthState = (details) => {
  const warnings = getTenantWarnings(details);
  const usage = details.subscription?.usage || {};
  let score = 100 - warnings.length * 12;

  if (details.subscription?.userLimit) {
    const ratio = usage.activeUsers / details.subscription.userLimit;
    if (ratio >= 0.9) {
      score -= 12;
    } else if (ratio >= 0.75) {
      score -= 6;
    }
  }

  if (details.subscription?.branchLimit) {
    const ratio = usage.branches / details.subscription.branchLimit;
    if (ratio >= 0.9) {
      score -= 10;
    } else if (ratio >= 0.75) {
      score -= 5;
    }
  }

  if (details.subscription?.leadLimitMonthly) {
    const ratio = (usage.leadsThisMonth || 0) / details.subscription.leadLimitMonthly;
    if (ratio >= 0.9) {
      score -= 8;
    } else if (ratio >= 0.75) {
      score -= 4;
    }
  }

  if (details.subscription?.applicationLimitMonthly) {
    const ratio =
      (usage.applicationsThisMonth || 0) / details.subscription.applicationLimitMonthly;
    if (ratio >= 0.9) {
      score -= 8;
    } else if (ratio >= 0.75) {
      score -= 4;
    }
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    warnings,
  };
};

const normalizeDateValue = (value) => {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const normalizeBoolean = (value, fallback = false) =>
  typeof value === 'boolean' ? value : fallback;

const buildBillingKpis = (subscriptions = [], planLookup = {}) => {
  const now = Date.now();
  const horizon = now + 14 * 24 * 60 * 60 * 1000;
  const summary = {
    activeTenants: 0,
    paidTenants: 0,
    trialTenants: 0,
    suspendedTenants: 0,
    expiringSubscriptions: 0,
    overdueRenewals: 0,
    mrr: 0,
    arr: 0,
  };

  subscriptions.forEach((subscription) => {
    const plan = planLookup[subscription.plan] || getBillingPlanFallback(subscription.plan);
    const status = String(subscription.status || '').toLowerCase();
    const paymentStatus = String(subscription.paymentStatus || '').toLowerCase();
    const nextRenewal =
      normalizeDateValue(subscription.renewalDate) ||
      normalizeDateValue(subscription.nextInvoiceDate) ||
      normalizeDateValue(subscription.currentPeriodEnd);

    if (['active', 'trial'].includes(status)) {
      summary.activeTenants += 1;
    }
    if (status === 'active') {
      summary.paidTenants += 1;
    }
    if (status === 'trial') {
      summary.trialTenants += 1;
    }
    if (['inactive', 'cancelled'].includes(status)) {
      summary.suspendedTenants += 1;
    }
    if (status === 'past_due' || ['past_due', 'failed'].includes(paymentStatus)) {
      summary.overdueRenewals += 1;
    }
    if (nextRenewal && nextRenewal.getTime() <= horizon && nextRenewal.getTime() >= now) {
      summary.expiringSubscriptions += 1;
    }

    const monthlyValue =
      subscription.billingCycle === 'yearly'
        ? Number(plan.priceYearly || 0) / 12
        : Number(plan.priceMonthly || 0);
    const annualValue =
      subscription.billingCycle === 'yearly'
        ? Number(plan.priceYearly || 0)
        : Number(plan.priceMonthly || 0) * 12;

    if (status === 'active') {
      summary.mrr += monthlyValue;
      summary.arr += annualValue;
    }
  });

  return {
    ...summary,
    mrr: Number(summary.mrr.toFixed(2)),
    arr: Number(summary.arr.toFixed(2)),
  };
};

const buildTenantInvoiceKpis = (invoices = []) => {
  const summary = buildInvoiceSummary(invoices);

  return {
    totalRevenue: Number(summary.paid.toFixed(2)),
    pendingPayments: Number(summary.pending.toFixed(2)),
    overdueAmount: Number(summary.overdue.toFixed(2)),
    overdueInvoices: summary.overdueCount,
    pendingInvoices: summary.pendingCount,
    totalInvoices: invoices.length,
  };
};

const serializeTenantUser = async (user, company = null, options = {}) => {
  const branch = user.branchId
    ? await Branch.findById(user.branchId).select('name code isHeadOffice').lean()
    : null;
  const effectiveAccess = await buildEffectiveAccess(user);
  const subscription =
    options.subscription?.toObject?.() ||
    options.subscription ||
    null;
  const impersonation = options.impersonation || {};
  const roleCandidates = [effectiveAccess.roleKey, user.primaryRoleKey, user.role];
  const workspaceZone = resolveWorkspaceZone(...roleCandidates);
  const isPlatformWorkspaceUser =
    isPlatformWorkspaceRole(...roleCandidates) && !Boolean(impersonation.isOwnerImpersonation);
  const tenantScopedCompanyId = isPlatformWorkspaceUser ? null : user.companyId;
  const serializedBranch = isPlatformWorkspaceUser ? null : branch;
  const serializedSubscription = isPlatformWorkspaceUser ? null : subscription;
  const featureAccess = isPlatformWorkspaceUser
    ? {}
    : subscription?.featureAccess || company?.subscription?.featureAccess || {};

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isSuperAdmin: isPlatformOwnerRole(...roleCandidates),
    primaryRoleKey: effectiveAccess.roleKey,
    roleName: effectiveAccess.roleName,
    workspaceZone,
    redirectPath: getWorkspaceRedirectPath(...roleCandidates),
    companyId: tenantScopedCompanyId,
    tenantId: tenantScopedCompanyId,
    branchId: isPlatformWorkspaceUser ? null : user.branchId || null,
    branch: serializedBranch,
    countries: Array.isArray(user.countries) ? user.countries : [],
    isHeadOffice: isPlatformWorkspaceUser ? false : effectiveAccess.isHeadOffice,
    managerEnabled: effectiveAccess.managerEnabled,
    effectivePermissions: effectiveAccess.permissions,
    fieldAccess: effectiveAccess.fieldAccess,
    permissionBundles: effectiveAccess.bundles,
    isOwnerImpersonation: Boolean(impersonation.isOwnerImpersonation),
    impersonatedBy: impersonation.impersonatedBy || null,
    subscription: serializedSubscription,
    featureAccess,
    company: company && !isPlatformWorkspaceUser
      ? {
        id: company._id,
        name: company.name,
        settings: company.settings,
        subscription: subscription || company.subscription,
      }
      : undefined,
    isActive: user.isActive,
  };
};

const canManagePlatformOwnerRole = (req) => req.user?.role === 'super_admin';

exports.listPlatformTeam = async (req, res) => {
  try {
    const company = await Company.findById(req.companyId).lean();
    const users = await User.find({
      companyId: req.companyId,
      role: { $in: PLATFORM_TEAM_ROLES },
      deletedAt: null,
    })
      .sort({ createdAt: -1 })
      .lean();

    const serializedUsers = await Promise.all(
      users.map((user) => serializeTenantUser(user, company))
    );

    return sendSuccess(res, 200, 'Platform team fetched successfully', {
      users: serializedUsers,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch platform team', error.message);
  }
};

exports.createPlatformTeamUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const requestedPrimaryRoleKey = normalizePlatformPrimaryRoleKey(
      req.body.primaryRoleKey || req.body.role
    );
    const requestedRole = resolvePlatformStoredRole(requestedPrimaryRoleKey);

    if (!name || !email || !password) {
      return sendError(res, 400, 'name, email, and password are required');
    }
    if (requestedRole === 'super_admin' && !canManagePlatformOwnerRole(req)) {
      return sendError(res, 403, 'Only the platform owner can create another super admin.');
    }

    const existingUser = await User.findOne({
      companyId: req.companyId,
      email: String(email).trim().toLowerCase(),
    });
    if (existingUser) {
      return sendError(res, 409, 'A platform team user with this email already exists.');
    }

    const company = await Company.findById(req.companyId);
    const user = new User({
      companyId: req.companyId,
      branchId: company?.headOfficeBranchId || null,
      name,
      email: String(email).trim().toLowerCase(),
      password,
      role: requestedRole,
      primaryRoleKey: requestedPrimaryRoleKey,
      permissionBundleIds: Array.isArray(req.body.permissionBundleIds)
        ? req.body.permissionBundleIds
        : [],
      permissions: Array.isArray(req.body.permissions) ? req.body.permissions : [],
      fieldAccessOverrides:
        req.body.fieldAccessOverrides && typeof req.body.fieldAccessOverrides === 'object'
          ? req.body.fieldAccessOverrides
          : {},
      isHeadOffice: true,
      managerEnabled: true,
      isActive: req.body.isActive !== false,
      invitedBy: req.user?._id,
    });
    await user.save();

    await logOwnerAction(req, {
      companyId: req.companyId,
      action: 'platform_team_user_created',
      module: 'super_admin',
      resource: 'platform_user',
      resourceId: user._id,
      resourceName: user.email,
      changes: {
        after: {
          email: user.email,
          role: user.role,
          primaryRoleKey: user.primaryRoleKey,
        },
      },
    });

    const serializedUser = await serializeTenantUser(user, company);
    return sendSuccess(res, 201, 'Platform team user created successfully', {
      user: serializedUser,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, 'A platform team user with this email already exists.');
    }
    return sendError(res, 500, 'Failed to create platform team user', error.message);
  }
};

exports.updatePlatformTeamUser = async (req, res) => {
  try {
    const user = await User.findOne({
      _id: req.params.id,
      companyId: req.companyId,
      role: { $in: PLATFORM_TEAM_ROLES },
      deletedAt: null,
    });

    if (!user) {
      return sendError(res, 404, 'Platform team user not found');
    }

    const requestedRole =
      typeof req.body.role === 'string' || typeof req.body.primaryRoleKey === 'string'
        ? normalizePlatformPrimaryRoleKey(req.body.primaryRoleKey || req.body.role)
        : '';

    if (requestedRole) {
      if (!PLATFORM_PRIMARY_ROLE_KEYS.includes(requestedRole)) {
        return sendError(res, 400, 'Invalid platform team role');
      }
      if (requestedRole === 'super_admin' && !canManagePlatformOwnerRole(req)) {
        return sendError(res, 403, 'Only the platform owner can promote another super admin.');
      }
      user.role = resolvePlatformStoredRole(requestedRole);
      user.primaryRoleKey = requestedRole;
    }

    if (typeof req.body.name === 'string') {
      user.name = req.body.name.trim();
    }
    if (typeof req.body.isActive !== 'undefined') {
      user.isActive = Boolean(req.body.isActive);
    }
    if (Array.isArray(req.body.permissionBundleIds)) {
      user.permissionBundleIds = req.body.permissionBundleIds;
    }
    if (Array.isArray(req.body.permissions)) {
      user.permissions = req.body.permissions;
    }
    if (req.body.fieldAccessOverrides && typeof req.body.fieldAccessOverrides === 'object') {
      user.fieldAccessOverrides = req.body.fieldAccessOverrides;
    }
    user.isHeadOffice = true;
    user.managerEnabled = true;

    await user.save();

    await logOwnerAction(req, {
      companyId: req.companyId,
      action: 'platform_team_user_updated',
      module: 'super_admin',
      resource: 'platform_user',
      resourceId: user._id,
      resourceName: user.email,
      changes: {
        after: {
          role: user.role,
          isActive: user.isActive,
        },
      },
    });

    const company = await Company.findById(req.companyId).lean();
    const serializedUser = await serializeTenantUser(user, company);
    return sendSuccess(res, 200, 'Platform team user updated successfully', {
      user: serializedUser,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to update platform team user', error.message);
  }
};

const generateCompanyId = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const companyId = `COMP_${Math.random().toString(36).substring(2, 11).toUpperCase()}`;
    const existing = await Company.findOne({ companyId }).select('_id').lean();
    if (!existing) {
      return companyId;
    }
  }
  throw new Error('Failed to generate a unique company identifier');
};

const getResolvedPlan = async (planKey) => {
  const normalized = normalizeKey(planKey || 'starter', 'starter');
  return getBillingPlanConfig(normalized);
};

const buildTenantSummary = async (company) => {
  const [subscription, workflowCount, publicFormCount, integrationCount] = await Promise.all([
    getEffectiveSubscription(company._id),
    CountryWorkflow.countDocuments({ companyId: company._id, isActive: true }),
    PublicLeadForm.countDocuments({ companyId: company._id, isActive: true }),
    WebsiteIntegrationSetting.countDocuments({ companyId: company._id, isActive: true }),
  ]);

  const countries = new Set([company.country].filter(Boolean));
  const branches = await Branch.find({ companyId: company._id, deletedAt: null })
    .select('name country')
    .lean();
  branches.forEach((branch) => {
    if (branch.country) {
      countries.add(branch.country);
    }
  });

  const health = buildHealthState({
    company,
    subscription,
    workflowCount,
    publicFormCount,
    integrationCount,
  });

  return {
    id: company._id,
    logo: company.settings?.logo || '',
    name: company.name,
    status: normalizeStatus(company, subscription),
    billingStatus: subscription.status,
    plan: subscription.plan,
    usersCount: subscription.usage?.activeUsers || 0,
    branchCount: subscription.usage?.branches || 0,
    countries: Array.from(countries),
    createdAt: company.createdAt,
    isPaused: company.isPaused,
    pauseReason: company.pauseReason || '',
    healthScore: health.score,
    warnings: health.warnings,
    company,
    subscription,
  };
};

const logOwnerAction = async (req, payload) => {
  await AuditLog.logAction(
    {
      companyId: payload.companyId || req.companyId,
      branchId: null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: payload.action,
      actionType: payload.actionType || 'super_admin',
      module: payload.module || 'super_admin',
      resource: payload.resource || 'tenant',
      resourceId: payload.resourceId,
      targetId: payload.targetId || payload.resourceId,
      resourceName: payload.resourceName,
      changes: payload.changes,
      status: payload.status || 'success',
      errorMessage: payload.errorMessage,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    },
    payload.metadata || {}
  );
};

const persistTenantAdminOnboardingStatus = async ({
  companyId,
  adminUser,
  inviteResult,
  actorUserId = null,
}) => {
  if (!companyId || !adminUser?._id || !inviteResult?.invite?._id) {
    return;
  }

  const safeFailureMessage =
    inviteResult.deliveryError?.message ||
    inviteResult.delivery?.errorMessageSafe ||
    inviteResult.delivery?.errorMessage ||
    '';

  await Company.findByIdAndUpdate(companyId, {
    $set: {
      'metadata.adminOnboarding': {
        userId: adminUser._id,
        loginEmail: adminUser.email,
        credentialStrategy: 'password_setup_link',
        inviteId: inviteResult.invite._id,
        inviteState: inviteResult.presentation?.state || 'pending',
        loginUrl: inviteResult.loginUrl || '',
        sendStatus: inviteResult.sendStatus || 'pending',
        replacementStatus: inviteResult.replacementStatus || 'not_applicable',
        emailDelivery: {
          status: inviteResult.delivery?.status || 'pending',
          mode: inviteResult.delivery?.mode || '',
          attemptedAt: inviteResult.delivery?.attemptedAt || inviteResult.invite.sentAt || null,
          messageId: inviteResult.delivery?.messageId || '',
          errorCode: inviteResult.delivery?.errorCode || '',
          errorMessageSafe: safeFailureMessage,
        },
        updatedAt: new Date(),
        updatedBy: actorUserId,
      },
    },
  });
};

exports.getOverview = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();

    const [
      totalTenants,
      activeSubscriptions,
      totalUsers,
      totalBranches,
      companies,
      templates,
      billingPlans,
      recentAuditLogs,
      subscriptions,
      tenantInvoices,
    ] = await Promise.all([
      Company.countDocuments({ deletedAt: null }),
      Subscription.countDocuments({ status: { $in: ['trial', 'active'] } }),
      User.countDocuments({ isActive: true, deletedAt: null }),
      Branch.countDocuments({ isActive: true, deletedAt: null }),
      Company.find({ deletedAt: null }).sort({ createdAt: -1 }).limit(8).lean(),
      Template.find({ status: 'active' }).sort({ usageCount: -1, name: 1 }).limit(6).lean(),
      BillingPlanConfig.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      AuditLog.find({}).sort({ createdAt: -1 }).limit(12).lean(),
      Subscription.find({}).lean(),
      TenantBillingInvoice.find({}).sort({ dueDate: -1, createdAt: -1 }).lean(),
    ]);

    const tenants = await Promise.all(companies.map((company) => buildTenantSummary(company)));
    const billingPlanLookup = billingPlans.reduce((accumulator, plan) => {
      accumulator[plan.key] = plan;
      return accumulator;
    }, {});
    const subscriptionDistribution = subscriptions.reduce((acc, subscription) => {
      acc[subscription.plan] = (acc[subscription.plan] || 0) + 1;
      return acc;
    }, {});
    const moduleUsage = subscriptions.reduce((acc, subscription) => {
      const featureAccess = subscription.featureAccess || {};
      Object.entries(featureAccess).forEach(([key, value]) => {
        if (value) {
          acc[key] = (acc[key] || 0) + 1;
        }
      });
      return acc;
    }, {});
    const billingOverview = buildBillingKpis(subscriptions, billingPlanLookup);
    const invoiceOverview = buildTenantInvoiceKpis(tenantInvoices);

    sendSuccess(res, 200, 'Super admin overview fetched successfully', {
      kpis: {
        totalTenants,
        activeSubscriptions,
        totalUsers,
        totalBranches,
      },
      billingOverview: {
        ...billingOverview,
        ...invoiceOverview,
      },
      tenants,
      templates,
      billingPlans,
      recentAuditLogs,
      recentTenantInvoices: tenantInvoices,
      subscriptionDistribution,
      moduleUsage,
      supportTools: {
        suspendedTenants: tenants.filter((tenant) => tenant.status === 'suspended').length,
        pastDueTenants: tenants.filter((tenant) => tenant.billingStatus === 'past_due').length,
        lowHealthTenants: tenants.filter((tenant) => tenant.healthScore < 70).length,
        onboardingAlerts: tenants.filter((tenant) => tenant.warnings.length >= 3).length,
        overdueInvoices: invoiceOverview.overdueInvoices,
      },
    });
  } catch (error) {
    sendError(res, 500, 'Failed to fetch super admin overview', error.message);
  }
};

exports.generateOnboardingRecommendations = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();
    const recommendation = await getTenantSetupRecommendations(req.body || {});
    return sendSuccess(res, 200, 'Onboarding recommendations generated successfully', {
      recommendation,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to generate onboarding recommendations', error.message);
  }
};

exports.listTenants = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();

    const { search, status, plan, billing, country } = req.query;
    const companyQuery = { deletedAt: null };

    if (search) {
      companyQuery.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { companyId: { $regex: search, $options: 'i' } },
      ];
    }

    if (country) {
      companyQuery.country = { $regex: `^${String(country).trim()}$`, $options: 'i' };
    }

    const companies = await Company.find(companyQuery).sort({ createdAt: -1 }).lean();
    let tenants = await Promise.all(companies.map((company) => buildTenantSummary(company)));

    if (status && status !== 'all') {
      tenants = tenants.filter((tenant) => tenant.status === status);
    }
    if (plan && plan !== 'all') {
      tenants = tenants.filter((tenant) => tenant.plan === plan);
    }
    if (billing && billing !== 'all') {
      tenants = tenants.filter((tenant) => tenant.billingStatus === billing);
    }

    sendSuccess(res, 200, 'Tenants fetched successfully', { tenants });
  } catch (error) {
    sendError(res, 500, 'Failed to fetch tenants', error.message);
  }
};

exports.getTenantDetail = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();

    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const [
      subscription,
      branches,
      users,
      workflows,
      forms,
      qrCodes,
      websiteIntegrations,
      automations,
      notificationTemplates,
      dashboardConfigs,
      assignmentRules,
      auditLogs,
      templates,
      billingPlans,
      billingProfile,
      tenantInvoices,
      adminInvite,
    ] = await Promise.all([
      getEffectiveSubscription(company._id),
      Branch.find({ companyId: company._id, deletedAt: null })
        .sort({ isHeadOffice: -1, name: 1 })
        .lean(),
      User.find({ companyId: company._id, deletedAt: null })
        .select('name email role primaryRoleKey branchId isActive countries isHeadOffice lastLogin')
        .populate('branchId', 'name code isHeadOffice')
        .sort({ name: 1 })
        .lean(),
      CountryWorkflow.find({ companyId: company._id, isActive: true }).sort({ country: 1 }).lean(),
      PublicLeadForm.find({ companyId: company._id }).sort({ createdAt: -1 }).lean(),
      QRCode.find({ companyId: company._id }).sort({ createdAt: -1 }).lean(),
      WebsiteIntegrationSetting.find({ companyId: company._id }).sort({ createdAt: -1 }).lean(),
      AutomationRule.find({ companyId: company._id }).sort({ createdAt: -1 }).lean(),
      NotificationTemplate.find({ companyId: company._id }).sort({ name: 1 }).lean(),
      DashboardConfig.find({ companyId: company._id }).sort({ createdAt: -1 }).lean(),
      AssignmentRuleConfig.find({ companyId: company._id }).sort({ createdAt: -1 }).lean(),
      AuditLog.find({ companyId: company._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Template.find({ status: 'active' }).sort({ usageCount: -1, name: 1 }).lean(),
      BillingPlanConfig.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      BillingProfile.findOne({ companyId: company._id }).lean(),
      getTenantBillingInvoices(company._id, { limit: 50 }),
      getLatestTenantAdminInvite({ company }),
    ]);

    const health = buildHealthState({
      company,
      subscription,
      workflowCount: workflows.length,
      publicFormCount: forms.length,
      integrationCount: websiteIntegrations.length,
    });

    return sendSuccess(res, 200, 'Tenant detail fetched successfully', {
      tenant: {
        ...company,
        status: normalizeStatus(company, subscription),
      },
      subscription,
      branches,
      users,
      workflows,
      forms,
      qrCodes,
      websiteIntegrations,
      automations,
      notificationTemplates,
      dashboardConfigs,
      assignmentRules,
      templates,
      billingPlans,
      billingProfile,
      adminInvite,
      tenantInvoices,
      tenantInvoiceSummary: buildInvoiceSummary(tenantInvoices),
      auditLogs,
      health,
      usageAlerts: [
        subscription.userLimit
          ? `${subscription.usage?.activeUsers || 0}/${subscription.userLimit} users in plan`
          : null,
        subscription.branchLimit
          ? `${subscription.usage?.branches || 0}/${subscription.branchLimit} branches in plan`
          : null,
        subscription.leadLimitMonthly
          ? `${subscription.usage?.leadsThisMonth || 0}/${subscription.leadLimitMonthly} leads this month`
          : null,
        subscription.applicationLimitMonthly
          ? `${subscription.usage?.applicationsThisMonth || 0}/${subscription.applicationLimitMonthly} applications this month`
          : null,
      ].filter(Boolean),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch tenant detail', error.message);
  }
};

exports.createTenant = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();

    const {
      salesAccountId,
      consultancy = {},
      adminUser = {},
      plan = {},
      branding = {},
      branches = [],
      onboardingProfile = {},
      organizationSetup = {},
      workflowSetup = {},
      roleSetup = {},
      starterData = {},
      activation = {},
      aiSetup = {},
      templateKey,
    } = req.body;

    let linkedSalesAccount = null;
    if (salesAccountId) {
      linkedSalesAccount = await SalesAccount.findOne({
        _id: salesAccountId,
        companyId: req.companyId,
      });

      if (!linkedSalesAccount) {
        return sendError(res, 404, 'Sales account not found for tenant handoff');
      }

      if (linkedSalesAccount.tenantId) {
        return sendError(res, 409, 'This sales account is already linked to a tenant');
      }
    }

    if (
      !consultancy.name ||
      !consultancy.email ||
      !adminUser.name ||
      !adminUser.email
    ) {
      return sendError(
        res,
        400,
        'Consultancy name/email and admin user name/email are required'
      );
    }

    const existingCompany = await Company.findOne({ email: consultancy.email }).lean();
    if (existingCompany) {
      return sendError(res, 409, 'A tenant with this company email already exists');
    }

    const existingUser = await User.findOne({ email: adminUser.email }).lean();
    if (existingUser) {
      return sendError(res, 409, 'The admin user email is already in use');
    }

    const requestedTemplateKey =
      (aiSetup?.applyRecommendations && aiSetup?.recommendation?.template?.key) ||
      templateKey ||
      '';
    const requestedPlanKey =
      (aiSetup?.applyRecommendations && aiSetup?.recommendation?.plan?.key) ||
      plan.key ||
      plan.plan ||
      'starter';
    const resolvedPlan = await getResolvedPlan(requestedPlanKey);
    const recommendedFeatureAccess =
      aiSetup?.applyRecommendations && aiSetup?.recommendation?.featureAccess
        ? aiSetup.recommendation.featureAccess
        : {};
    const workspaceIsActive =
      typeof activation.activateWorkspace === 'boolean' ? activation.activateWorkspace : true;
    const company = await Company.create({
      companyId: await generateCompanyId(),
      name: consultancy.name,
      email: consultancy.email,
      country: consultancy.country || 'Nepal',
      timezone: consultancy.timezone || 'Asia/Kathmandu',
      website: consultancy.website || undefined,
      description: consultancy.description || '',
      settings: {
        currency: consultancy.currency || 'USD',
        primaryColor: branding.primaryColor || '#0f766e',
        secondaryColor: branding.secondaryColor || '#0f172a',
        accentColor: branding.accentColor || '#2dd4bf',
        fontFamily: branding.fontFamily || 'DM Sans',
        logo: branding.logo || '',
        loginHeading:
          branding.loginHeading || 'Sign in to your education operations workspace',
        loginSubheading:
          branding.loginSubheading ||
          'Manage counselling, applications, billing, and branch operations from one tenant-safe CRM.',
        supportEmail: branding.supportEmail || consultancy.email,
      },
      adminContact: {
        name: adminUser.name,
        email: adminUser.email,
        phone: adminUser.phone || '',
      },
      subscription: {
        plan:
          resolvedPlan.key === 'enterprise'
            ? 'enterprise'
            : resolvedPlan.key === 'growth'
              ? 'professional'
              : 'free',
        status: plan.status || 'trial',
        nextBillingDate: plan.nextBillingDate || null,
      },
      limits: {
        maxUsers: resolvedPlan.userLimit,
        maxCounselors: Math.max(3, Math.min(resolvedPlan.userLimit, 20)),
        maxStudents: 1000,
      },
      isActive: workspaceIsActive,
      isPaused: !workspaceIsActive,
      pauseReason: workspaceIsActive ? '' : 'Awaiting platform activation',
      metadata: {
        onboardingStatus: workspaceIsActive ? 'completed' : 'draft',
        onboardingCompletedAt: null,
        createdFromSuperAdmin: true,
        onboardingProfile,
      },
    });

    await ensureCompanySaaSSetup(company._id);
    await BillingProfile.findOneAndUpdate(
      { companyId: company._id },
      {
        $set: {
          billingEmail: consultancy.email,
          currency: consultancy.currency || 'USD',
          billingCycle: plan.billingCycle || 'monthly',
          status: plan.status === 'past_due' ? 'past_due' : 'active',
        },
      },
      { upsert: true, new: true }
    );

    const headOfficeBranch =
      (await Branch.findOne({ companyId: company._id, isHeadOffice: true })) ||
      (await Branch.create({
        companyId: company._id,
        name: 'Head Office',
        code: 'HO',
        location: consultancy.country || 'Head Office',
        country: consultancy.country || 'Nepal',
        isHeadOffice: true,
        visibility: 'tenant',
        isActive: true,
      }));

    const admin = new User({
      companyId: company._id,
      branchId: headOfficeBranch._id,
      name: adminUser.name,
      email: adminUser.email,
      password: buildTemporaryPassword(),
      phone: adminUser.phone || '',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      countries: Array.isArray(adminUser.countries) ? adminUser.countries : [],
      isHeadOffice: true,
      managerEnabled: true,
      isActive: true,
      invitedBy: req.user?._id,
    });
    await admin.save();

    const branchPayloads = branches
      .filter((branch) => branch?.name)
      .map((branch, index) => ({
        companyId: company._id,
        name: branch.name,
        code: branch.code || `BR${index + 1}`,
        city: branch.city || '',
        state: branch.state || '',
        country: branch.country || consultancy.country || '',
        location: [branch.city, branch.country].filter(Boolean).join(', '),
        email: branch.email || '',
        contactNumber: branch.contactNumber || '',
        visibility: branch.visibility || 'branch',
        isActive: branch.isActive !== false,
        isHeadOffice: false,
      }));

    if (branchPayloads.length) {
      for (const branchPayload of branchPayloads) {
        const exists = await Branch.findOne({
          companyId: company._id,
          name: branchPayload.name,
        }).lean();
        if (!exists) {
          await Branch.create(branchPayload);
        }
      }
    }

    const completedMetadata = {
      onboardingStatus: workspaceIsActive ? 'completed' : 'draft',
      createdFromSuperAdmin: true,
      onboardingCompletedAt: workspaceIsActive ? new Date() : null,
      onboardingProfile,
    };
    if (aiSetup?.applyRecommendations && aiSetup?.recommendation) {
      completedMetadata.aiSetup = {
        provider: aiSetup.recommendation.provider || 'heuristic_local',
        summary: aiSetup.recommendation.summary || '',
        requestedAt: new Date(),
        templateKey: aiSetup?.recommendation?.template?.key || null,
        planKey: aiSetup?.recommendation?.plan?.key || null,
      };
    }

    await Company.findByIdAndUpdate(company._id, {
      owner: admin._id,
      headOfficeBranchId: headOfficeBranch._id,
      metadata: completedMetadata,
    });

    const subscription = await Subscription.findOne({ companyId: company._id });
    if (subscription) {
      subscription.plan = resolvedPlan.key;
      subscription.status = plan.status || 'trial';
      subscription.billingCycle = plan.billingCycle || 'monthly';
      subscription.userLimit = Number(plan.userLimit || resolvedPlan.userLimit);
      subscription.branchLimit = Number(plan.branchLimit || resolvedPlan.branchLimit);
      subscription.storageLimitGb = Number(plan.storageLimitGb || resolvedPlan.storageLimitGb || 0);
      subscription.documentLimit = Number(plan.documentLimit || resolvedPlan.documentLimit || 0);
      subscription.leadLimitMonthly = Number(
        plan.leadLimitMonthly || resolvedPlan.leadLimitMonthly || 0
      );
      subscription.applicationLimitMonthly = Number(
        plan.applicationLimitMonthly || resolvedPlan.applicationLimitMonthly || 0
      );
      subscription.featureAccess = {
        ...(resolvedPlan.featureAccess || {}),
        ...recommendedFeatureAccess,
        ...(plan.featureAccess || {}),
      };
      subscription.paymentStatus = plan.paymentStatus || subscription.paymentStatus;
      subscription.trialStartedAt =
        plan.status === 'trial' ? normalizeDateValue(plan.trialStartedAt) || new Date() : null;
      subscription.trialEndsAt =
        plan.status === 'trial'
          ? normalizeDateValue(plan.trialEndsAt) ||
            (resolvedPlan.trialDays
              ? new Date(Date.now() + resolvedPlan.trialDays * 24 * 60 * 60 * 1000)
              : null)
          : null;
      subscription.nextInvoiceDate = plan.nextBillingDate || subscription.nextInvoiceDate;
      subscription.renewalDate =
        normalizeDateValue(plan.renewalDate) ||
        normalizeDateValue(plan.nextBillingDate) ||
        subscription.renewalDate;
      await subscription.save();
      clearSubscriptionCache(company._id);
      clearAuthContextCache(company._id);
    }

    if (linkedSalesAccount) {
      linkedSalesAccount.tenantId = company._id;
      linkedSalesAccount.onboardingStatus = workspaceIsActive
        ? 'tenant_created'
        : 'tenant_draft';
      linkedSalesAccount.billingStatus = linkedSalesAccount.createInitialInvoice
        ? 'invoice_pending'
        : linkedSalesAccount.billingStatus || 'pending_setup';
      linkedSalesAccount.updatedBy = req.user._id;
      linkedSalesAccount.onboardingPayload = {
        ...(linkedSalesAccount.onboardingPayload || {}),
        consultancy: {
          ...(linkedSalesAccount.onboardingPayload?.consultancy || {}),
          name: consultancy.name,
          email: consultancy.email,
          country: consultancy.country || 'Nepal',
          currency: consultancy.currency || 'USD',
          timezone: consultancy.timezone || 'Asia/Kathmandu',
        },
        adminUser: {
          ...(linkedSalesAccount.onboardingPayload?.adminUser || {}),
          name: adminUser.name,
          email: adminUser.email,
          phone: adminUser.phone || '',
        },
        plan: {
          ...(linkedSalesAccount.onboardingPayload?.plan || {}),
          key: resolvedPlan.key,
          billingCycle: plan.billingCycle || 'monthly',
          status: plan.status || 'trial',
        },
      };

      if (
        linkedSalesAccount.createInitialInvoice &&
        !linkedSalesAccount.tenantBillingInvoiceId &&
        Number(linkedSalesAccount.contractValue || 0) > 0
      ) {
        const createdInvoice = await createTenantBillingInvoice({
          companyId: company._id,
          payload: {
            amount: linkedSalesAccount.contractValue,
            currency: consultancy.currency || 'USD',
            dueDate:
              normalizeDateValue(plan.nextBillingDate) ||
              new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            notes: `Initial SaaS onboarding invoice from sales account ${linkedSalesAccount._id}`,
            planKey: linkedSalesAccount.plan || resolvedPlan.key,
            planName: linkedSalesAccount.plan || resolvedPlan.name,
            billingPeriodLabel: 'Initial onboarding invoice',
          },
          actorUserId: req.user._id,
        });

        linkedSalesAccount.tenantBillingInvoiceId = createdInvoice.invoice._id;
        linkedSalesAccount.billingStatus =
          createdInvoice.invoice.status === 'paid' ? 'active' : 'invoice_pending';
      }

      await linkedSalesAccount.save();
    }

    let appliedTemplateSummary = null;
    if (requestedTemplateKey) {
      const template = await Template.findOne({
        key: normalizeKey(requestedTemplateKey),
        status: 'active',
      });
      if (template) {
        appliedTemplateSummary = await applyTemplateToTenant({
          companyId: company._id,
          template,
          actorUserId: req.user._id,
        });
      }
    }

    let aiDashboardConfig = null;
    if (aiSetup?.applyRecommendations && aiSetup?.recommendation) {
      aiDashboardConfig = await applyTenantSetupRecommendation({
        companyId: company._id,
        recommendation: aiSetup.recommendation,
        actorUserId: req.user._id,
      });
    }

    const onboardingSummary = await applyTenantOnboardingConfiguration({
      company: await Company.findById(company._id),
      headOfficeBranch: await Branch.findById(headOfficeBranch._id),
      adminUser: admin,
      branchInputs: branches,
      organizationSetup,
      onboardingProfile,
      workflowSetup,
      roleSetup,
      starterData,
      recommendation: aiSetup?.applyRecommendations ? aiSetup?.recommendation || null : null,
      actorUserId: req.user._id,
    });

    const finalizedCompany = await Company.findById(company._id).lean();
    const adminInvite = await issueTenantAdminInvite({
      company: finalizedCompany,
      user: admin,
      actor: req.user,
      source: 'super_admin_tenant_creation',
    });
    await persistTenantAdminOnboardingStatus({
      companyId: company._id,
      adminUser: admin,
      inviteResult: adminInvite,
      actorUserId: req.user?._id || null,
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_admin_invite_sent',
      module: 'tenants',
      resource: 'tenant_admin_invite',
      resourceId: adminInvite.invite._id,
      targetId: admin._id,
      resourceName: admin.email,
      changes: {
        after: {
          userId: admin._id,
          email: admin.email,
          expiresAt: adminInvite.invite.expiresAt,
          deliveryMode: adminInvite.delivery?.mode || '',
          deliveryStatus: adminInvite.delivery?.status || 'pending',
        },
      },
      status: adminInvite.deliveryFailed ? 'failure' : 'success',
      errorMessage: adminInvite.deliveryFailed
        ? adminInvite.deliveryError?.message || 'Invite delivery failed'
        : '',
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_created',
      module: 'tenants',
      resource: 'tenant',
      resourceId: company._id,
      resourceName: company.name,
      changes: {
        after: {
          consultancy,
          plan: {
            key: resolvedPlan.key,
            status: plan.status || 'trial',
            billingCycle: plan.billingCycle || 'monthly',
          },
          salesAccountId: linkedSalesAccount?._id || null,
          templateKey: requestedTemplateKey || null,
          onboardingProfile,
          organizationSetup,
          workflowSetup: {
            followUpStyle:
              onboardingSummary?.workflowSummary?.followUpStyle ||
              workflowSetup?.followUpStyle ||
              onboardingProfile?.followUpProcessStyle ||
              'balanced',
            workflowCount: onboardingSummary?.workflowSummary?.workflowCount || 0,
          },
          roleSetup: onboardingSummary?.roleSummary || {},
          starterData: onboardingSummary?.starterDataSummary || {},
          activation: {
            activateWorkspace: workspaceIsActive,
          },
          aiSetupApplied: Boolean(aiDashboardConfig),
        },
      },
    });

    const tenantSummary = await buildTenantSummary(await Company.findById(company._id).lean());

    return sendSuccess(
      res,
      201,
      adminInvite.deliveryFailed
        ? 'Tenant created, but the tenant admin invite email could not be delivered. Review SMTP and resend the invite from tenant detail.'
        : 'Tenant created successfully',
      {
        tenant: tenantSummary,
        admin: {
          id: admin._id,
          name: admin.name,
          email: admin.email,
        },
        onboarding: {
          loginEmail: admin.email,
          credentialStrategy: 'password_setup_link',
          loginUrl: adminInvite.loginUrl || '',
          emailStatus: adminInvite.delivery?.status || 'pending',
          emailMode: adminInvite.delivery?.mode || '',
          emailSent: !adminInvite.deliveryFailed,
        },
        adminInvite: adminInvite.presentation,
        inviteStatus: adminInvite.sendStatus,
        inviteReplacementStatus: adminInvite.replacementStatus,
        appliedTemplateSummary,
        aiDashboardConfig,
        onboardingSummary,
      }
    );
  } catch (error) {
    return sendError(res, 500, 'Failed to create tenant', error.message);
  }
};

exports.resendTenantInvite = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const resendResult = await resendTenantAdminInvite({
      company,
      actor: req.user,
      source: 'super_admin_resend',
    });
    await persistTenantAdminOnboardingStatus({
      companyId: company._id,
      adminUser: resendResult.user,
      inviteResult: resendResult,
      actorUserId: req.user?._id || null,
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_admin_invite_resent',
      module: 'tenants',
      resource: 'tenant_admin_invite',
      resourceId: resendResult.invite._id,
      targetId: resendResult.user?._id || resendResult.invite.userId,
      resourceName: resendResult.user?.email || resendResult.invite.email,
      changes: {
        after: {
          revokedInviteIds: resendResult.revokedInviteIds,
          revokedCount: resendResult.revokedCount,
          expiresAt: resendResult.invite.expiresAt,
          deliveryMode: resendResult.delivery?.mode || '',
          deliveryStatus: resendResult.delivery?.status || 'pending',
          sendStatus: resendResult.sendStatus,
          replacementStatus: resendResult.replacementStatus,
        },
      },
      status: resendResult.deliveryFailed ? 'failure' : 'success',
      errorMessage: resendResult.deliveryFailed
        ? resendResult.deliveryError?.message || 'Invite delivery failed'
        : '',
    });

    return sendSuccess(
      res,
      200,
      resendResult.deliveryFailed
        ? 'A fresh tenant admin invite was issued, but the email could not be delivered. Fix SMTP or resend again after the cooldown window.'
        : 'Tenant admin invite resent successfully',
      {
        adminInvite: resendResult.presentation,
        onboarding: {
          loginEmail: resendResult.user?.email || resendResult.invite.email,
          credentialStrategy: 'password_setup_link',
          loginUrl: resendResult.loginUrl || '',
          emailStatus: resendResult.delivery?.status || 'pending',
          emailMode: resendResult.delivery?.mode || '',
          emailSent: !resendResult.deliveryFailed,
        },
        status: resendResult.sendStatus,
        replacementStatus: resendResult.replacementStatus,
        revokedInviteIds: resendResult.revokedInviteIds,
        revokedCount: resendResult.revokedCount,
      }
    );
  } catch (error) {
    if (error.code === 'INVITE_USER_NOT_FOUND') {
      return sendError(res, 404, error.message);
    }

    if (error.code === 'INVITE_ALREADY_ACCEPTED') {
      return sendError(res, 409, error.message);
    }

    if (['INVITE_RESEND_COOLDOWN', 'INVITE_RESEND_RATE_LIMIT'].includes(error.code)) {
      return sendError(res, 429, error.message, {
        code: error.code,
        status: error.status || 'blocked',
        canRetryAt: error.canRetryAt || null,
        retryAfterSeconds: error.retryAfterSeconds || null,
        recentInviteCount: error.recentInviteCount || null,
      });
    }

    return sendError(res, 500, 'Failed to resend tenant admin invite', error.message);
  }
};

exports.updateTenantStatus = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const nextStatus = String(req.body.status || '').toLowerCase();
    const pauseReason = String(req.body.pauseReason || '').trim();

    if (!['active', 'trial', 'suspended', 'cancelled', 'past_due'].includes(nextStatus)) {
      return sendError(res, 400, 'Invalid tenant status');
    }

    company.isActive = !['suspended', 'cancelled'].includes(nextStatus);
    company.isPaused = nextStatus === 'suspended';
    company.pauseReason = pauseReason;
    company.subscription = {
      ...(company.subscription?.toObject ? company.subscription.toObject() : company.subscription || {}),
      status:
        nextStatus === 'suspended'
          ? 'suspended'
          : nextStatus === 'cancelled'
            ? 'cancelled'
            : nextStatus,
    };
    await company.save();

    await Subscription.findOneAndUpdate(
      { companyId: company._id },
      {
        $set: {
          status:
            nextStatus === 'suspended'
              ? 'inactive'
              : nextStatus === 'cancelled'
                ? 'cancelled'
                : nextStatus,
          suspensionReason: nextStatus === 'suspended' ? pauseReason : '',
        },
      }
    );
    clearSubscriptionCache(company._id);
    clearAuthContextCache(company._id);

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_status_updated',
      module: 'tenants',
      resource: 'tenant',
      resourceId: company._id,
      resourceName: company.name,
      changes: { after: { status: nextStatus, pauseReason } },
    });

    return sendSuccess(res, 200, 'Tenant status updated successfully');
  } catch (error) {
    return sendError(res, 500, 'Failed to update tenant status', error.message);
  }
};

exports.updateTenantSubscription = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const subscription = await Subscription.findOne({ companyId: company._id });
    if (!subscription) {
      return sendError(res, 404, 'Tenant subscription not found');
    }

    const resolvedPlan = await getResolvedPlan(req.body.plan || subscription.plan || 'starter');
    const manualInvoicePayload =
      req.body.manualInvoice && typeof req.body.manualInvoice === 'object'
        ? req.body.manualInvoice
        : null;
    subscription.plan = resolvedPlan.key;
    subscription.status = req.body.status || subscription.status;
    subscription.billingCycle = req.body.billingCycle || subscription.billingCycle;
    subscription.userLimit = Number(
      req.body.userLimit ?? subscription.userLimit ?? resolvedPlan.userLimit
    );
    subscription.branchLimit = Number(
      req.body.branchLimit ?? subscription.branchLimit ?? resolvedPlan.branchLimit
    );
    subscription.storageLimitGb = Number(
      req.body.storageLimitGb ??
        subscription.storageLimitGb ??
        resolvedPlan.storageLimitGb ??
        0
    );
    subscription.documentLimit = Number(
      req.body.documentLimit ?? subscription.documentLimit ?? resolvedPlan.documentLimit ?? 0
    );
    subscription.leadLimitMonthly = Number(
      req.body.leadLimitMonthly ??
        subscription.leadLimitMonthly ??
        resolvedPlan.leadLimitMonthly ??
        0
    );
    subscription.applicationLimitMonthly = Number(
      req.body.applicationLimitMonthly ??
        subscription.applicationLimitMonthly ??
        resolvedPlan.applicationLimitMonthly ??
        0
    );
    subscription.featureAccess = {
      ...(resolvedPlan.featureAccess || {}),
      ...(subscription.featureAccess?.toObject
        ? subscription.featureAccess.toObject()
        : subscription.featureAccess || {}),
      ...(req.body.featureAccess || {}),
    };
    subscription.provider = req.body.provider || subscription.provider;
    subscription.paymentStatus = req.body.paymentStatus || subscription.paymentStatus;
    subscription.trialStartedAt =
      normalizeDateValue(req.body.trialStartedAt) || subscription.trialStartedAt;
    subscription.trialEndsAt = normalizeDateValue(req.body.trialEndsAt) || subscription.trialEndsAt;
    subscription.currentPeriodStart =
      normalizeDateValue(req.body.currentPeriodStart) || subscription.currentPeriodStart;
    subscription.currentPeriodEnd =
      normalizeDateValue(req.body.currentPeriodEnd) || subscription.currentPeriodEnd;
    subscription.renewalDate = normalizeDateValue(req.body.renewalDate) || subscription.renewalDate;
    subscription.nextInvoiceDate =
      normalizeDateValue(req.body.nextInvoiceDate) || subscription.nextInvoiceDate;
    subscription.suspensionReason =
      typeof req.body.suspensionReason === 'string'
        ? req.body.suspensionReason.trim()
        : subscription.suspensionReason;
    await subscription.save();
    clearSubscriptionCache(company._id);
    clearAuthContextCache(company._id);

    company.subscription = {
      ...(company.subscription?.toObject ? company.subscription.toObject() : company.subscription || {}),
      plan:
        resolvedPlan.key === 'enterprise'
          ? 'enterprise'
          : resolvedPlan.key === 'growth'
            ? 'professional'
            : 'free',
      status:
        subscription.status === 'inactive'
          ? 'suspended'
          : subscription.status === 'active'
            ? 'active'
            : subscription.status,
      nextBillingDate:
        normalizeDateValue(req.body.nextInvoiceDate) ||
        normalizeDateValue(req.body.renewalDate) ||
        company.subscription?.nextBillingDate ||
        null,
    };
    company.limits = {
      ...(company.limits?.toObject ? company.limits.toObject() : company.limits || {}),
      maxUsers: subscription.userLimit,
      storageGB: subscription.storageLimitGb || company.limits?.storageGB || 0,
    };
    company.isActive = !['inactive', 'cancelled'].includes(subscription.status);
    company.isPaused = subscription.status === 'inactive';
    company.pauseReason = subscription.suspensionReason || company.pauseReason || '';
    await company.save();

    let createdInvoice = null;
    if (manualInvoicePayload) {
      const created = await createTenantBillingInvoice({
        companyId: company._id,
        payload: {
          invoiceNumber: manualInvoicePayload.invoiceNumber,
          amount: manualInvoicePayload.amount,
          currency: manualInvoicePayload.currency,
          status: manualInvoicePayload.status,
          dueDate: manualInvoicePayload.dueAt,
          paidAt: manualInvoicePayload.paidAt,
          notes: manualInvoicePayload.notes,
          planKey: resolvedPlan.key,
          planName: resolvedPlan.name,
        },
        actorUserId: req.user._id,
      });
      createdInvoice = created.invoice;
    }

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_subscription_updated',
      module: 'billing',
      resource: 'subscription',
      resourceId: subscription._id,
      resourceName: company.name,
      changes: { after: req.body },
    });

    return sendSuccess(res, 200, 'Tenant subscription updated successfully', {
      subscription,
      planConfig: resolvedPlan,
      invoice: createdInvoice,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to update tenant subscription', error.message);
  }
};

exports.createTenantInvoice = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    if (typeof req.body.amount === 'undefined' || !req.body.dueDate) {
      return sendError(res, 400, 'amount and dueDate are required');
    }

    const created = await createTenantBillingInvoice({
      companyId: company._id,
      payload: req.body,
      actorUserId: req.user._id,
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_invoice_created',
      module: 'billing',
      resource: 'tenant_invoice',
      resourceId: created.invoice._id,
      resourceName: created.invoice.invoiceNumber,
      changes: {
        after: {
          amount: created.invoice.amount,
          dueDate: created.invoice.dueDate,
          status: created.invoice.status,
        },
      },
    });

    return sendSuccess(res, 201, 'Tenant invoice created successfully', {
      invoice: created.invoice,
      summary: created.summary,
      billingProfile: created.billingProfile,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, 'An invoice with this number already exists for the tenant');
    }
    return sendError(res, 400, 'Failed to create tenant invoice', error.message);
  }
};

exports.updateTenantInvoice = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const updated = await updateTenantBillingInvoice({
      companyId: company._id,
      invoiceId: req.params.invoiceId,
      payload: req.body,
      actorUserId: req.user._id,
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_invoice_updated',
      module: 'billing',
      resource: 'tenant_invoice',
      resourceId: updated.invoice._id,
      resourceName: updated.invoice.invoiceNumber,
      changes: {
        after: {
          amount: updated.invoice.amount,
          dueDate: updated.invoice.dueDate,
          status: updated.invoice.status,
        },
      },
    });

    return sendSuccess(res, 200, 'Tenant invoice updated successfully', {
      invoice: updated.invoice,
      summary: updated.summary,
      billingProfile: updated.billingProfile,
    });
  } catch (error) {
    if (error.message === 'Tenant invoice not found') {
      return sendError(res, 404, error.message);
    }
    if (error.code === 11000) {
      return sendError(res, 409, 'An invoice with this number already exists for the tenant');
    }
    return sendError(res, 400, 'Failed to update tenant invoice', error.message);
  }
};

exports.getTemplates = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();
    const templates = await Template.find({}).sort({ status: 1, usageCount: -1, name: 1 }).lean();
    return sendSuccess(res, 200, 'Templates fetched successfully', { templates });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch templates', error.message);
  }
};

exports.saveTemplate = async (req, res) => {
  try {
    const key = normalizeKey(req.body.key || req.body.name, 'template');
    const template = await Template.findOneAndUpdate(
      { key },
      {
        $set: {
          name: req.body.name || key,
          description: req.body.description || '',
          category: req.body.category || 'custom',
          status: req.body.status || 'active',
          countries: Array.isArray(req.body.countries) ? req.body.countries : [],
          tags: Array.isArray(req.body.tags) ? req.body.tags : [],
          configuration: req.body.configuration || {},
          updatedBy: req.user._id,
          metadata: req.body.metadata || {},
        },
        $setOnInsert: {
          key,
          createdBy: req.user._id,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    await logOwnerAction(req, {
      action: 'template_saved',
      module: 'templates',
      resource: 'template',
      resourceId: template._id,
      resourceName: template.name,
      changes: { after: req.body },
    });

    return sendSuccess(res, 200, 'Template saved successfully', { template });
  } catch (error) {
    return sendError(res, 400, 'Failed to save template', error.message);
  }
};

exports.applyTemplate = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const template = await Template.findOne({
      key: normalizeKey(req.body.templateKey || req.body.key),
      status: 'active',
    });
    if (!template) {
      return sendError(res, 404, 'Template not found');
    }

    const summary = await applyTemplateToTenant({
      companyId: company._id,
      template,
      actorUserId: req.user._id,
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'template_applied',
      module: 'templates',
      resource: 'tenant',
      resourceId: company._id,
      resourceName: company.name,
      changes: {
        after: {
          templateKey: template.key,
          summary,
        },
      },
    });

    return sendSuccess(res, 200, 'Template applied successfully', { summary, template });
  } catch (error) {
    return sendError(res, 500, 'Failed to apply template', error.message);
  }
};

exports.getBillingPlans = async (req, res) => {
  try {
    await ensureControlPlaneSeedData();
    const plans = await BillingPlanConfig.find({}).sort({ sortOrder: 1, name: 1 }).lean();
    return sendSuccess(res, 200, 'Billing plans fetched successfully', { plans });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch billing plans', error.message);
  }
};

exports.saveBillingPlan = async (req, res) => {
  try {
    const key = normalizeKey(req.body.key || req.body.name, 'starter');
    const fallback = await getResolvedPlan(key);
    const plan = await BillingPlanConfig.findOneAndUpdate(
      { key },
      {
        $set: {
          name: req.body.name || key,
          description: req.body.description || '',
          priceMonthly: Number(req.body.priceMonthly || 0),
          priceYearly: Number(req.body.priceYearly || 0),
          userLimit: Number(req.body.userLimit || fallback.userLimit || 10),
          branchLimit: Number(req.body.branchLimit || fallback.branchLimit || 2),
          storageLimitGb: Number(req.body.storageLimitGb || fallback.storageLimitGb || 5),
          documentLimit: Number(req.body.documentLimit || fallback.documentLimit || 500),
          leadLimitMonthly: Number(
            req.body.leadLimitMonthly || fallback.leadLimitMonthly || 500
          ),
          applicationLimitMonthly: Number(
            req.body.applicationLimitMonthly || fallback.applicationLimitMonthly || 200
          ),
          trialEligible: normalizeBoolean(req.body.trialEligible, fallback.trialEligible !== false),
          trialDays: Number(req.body.trialDays || fallback.trialDays || 14),
          featureAccess: {
            ...(fallback.featureAccess || {}),
            ...(req.body.featureAccess || {}),
          },
          isDefault: Boolean(req.body.isDefault),
          isActive: req.body.isActive !== false,
          sortOrder: Number(req.body.sortOrder || 0),
          metadata: req.body.metadata || {},
        },
        $setOnInsert: {
          key,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    clearBillingPlanCache(key);

    await logOwnerAction(req, {
      action: 'billing_plan_saved',
      module: 'billing',
      resource: 'billing_plan',
      resourceId: plan._id,
      resourceName: plan.name,
      changes: { after: req.body },
    });

    return sendSuccess(res, 200, 'Billing plan saved successfully', { plan });
  } catch (error) {
    return sendError(res, 400, 'Failed to save billing plan', error.message);
  }
};

exports.impersonateTenant = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return sendError(res, 404, 'Tenant not found');
    }

    const user =
      (await User.findOne({
        companyId: company._id,
        isActive: true,
        role: { $in: ['head_office_admin', 'admin', 'branch_manager'] },
      })
        .sort({ isHeadOffice: -1, createdAt: 1 })
        .select('-password')) ||
      (await User.findOne({ companyId: company._id, isActive: true })
        .sort({ createdAt: 1 })
        .select('-password'));

    if (!user) {
      return sendError(res, 404, 'No active tenant user available for impersonation');
    }

    await ensureCompanySaaSSetup(company._id);
    const subscription = await getEffectiveSubscription(company._id, {
      includeUsage: false,
    });
    const serializedUser = await serializeTenantUser(user, company, {
      subscription,
      impersonation: {
        isOwnerImpersonation: true,
        impersonatedBy: req.user._id,
      },
    });
    const token = jwt.sign(
      {
        userId: user._id,
        companyId: company._id,
        role: user.role,
        primaryRoleKey: user.primaryRoleKey || user.role,
        email: user.email,
        impersonatedBy: req.user._id,
        ownerImpersonation: true,
      },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    setAuthSessionCookie(res, token, {
      maxAgeMs: DEFAULT_IMPERSONATION_MAX_AGE_MS,
    });

    await logOwnerAction(req, {
      companyId: company._id,
      action: 'tenant_impersonated',
      module: 'support',
      resource: 'tenant',
      resourceId: company._id,
      resourceName: company.name,
      changes: {
        after: {
          userId: user._id,
          userEmail: user.email,
        },
      },
    });

    return sendSuccess(res, 200, 'Impersonation token issued successfully', {
      token,
      user: serializedUser,
      company: {
        id: company._id,
        name: company.name,
        settings: company.settings,
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to impersonate tenant', error.message);
  }
};

exports.exitTenantImpersonation = async (req, res) => {
  try {
    if (!req.isOwnerImpersonation || !req.impersonatedBy) {
      return sendError(res, 400, 'No active tenant impersonation session to exit');
    }

    const ownerUser = await User.findById(req.impersonatedBy).select('-password');
    if (!ownerUser || !ownerUser.isActive) {
      return sendError(res, 404, 'Original platform user could not be restored');
    }

    const ownerCompany = ownerUser.companyId
      ? await Company.findById(ownerUser.companyId).lean()
      : null;
    const ownerIsPlatformUser = isPlatformWorkspaceRole(
      ownerUser.primaryRoleKey || ownerUser.role,
      ownerUser.role
    );

    if (ownerUser.companyId && !ownerCompany) {
      return sendError(res, 404, 'Original platform workspace is unavailable');
    }

    const token = jwt.sign(
      {
        userId: ownerUser._id,
        companyId: ownerUser.companyId || null,
        role: ownerUser.role,
        primaryRoleKey: ownerUser.primaryRoleKey || ownerUser.role,
        email: ownerUser.email,
        workspaceZone: ownerIsPlatformUser ? 'platform' : 'tenant',
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    setAuthSessionCookie(res, token);

    const subscription = ownerCompany
      ? await getEffectiveSubscription(ownerCompany._id, {
        includeUsage: false,
      })
      : null;
    const serializedUser = await serializeTenantUser(ownerUser, ownerCompany, {
      subscription,
    });

    await logOwnerAction(req, {
      companyId: req.companyId,
      action: 'tenant_impersonation_exited',
      module: 'support',
      resource: 'tenant',
      resourceId: req.companyId,
      resourceName: req.company?.name || 'Tenant',
      changes: {
        after: {
          restoredUserId: ownerUser._id,
          restoredUserEmail: ownerUser.email,
        },
      },
    });

    return sendSuccess(res, 200, 'Impersonation exited successfully', {
      token,
      user: serializedUser,
      company: ownerCompany
        ? {
          id: ownerCompany._id,
          name: ownerCompany.name,
          settings: ownerCompany.settings,
        }
        : null,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to exit impersonation', error.message);
  }
};

exports.getSystemHealth = async (req, res) => {
  try {
    const mongoState = mongoose.connection.readyState;
    const mongoConnected = mongoState === 1;
    const authChecks = [];
    let authStatus = 'healthy';

    if (!JWT_SECRET) {
      authStatus = 'down';
      authChecks.push('JWT secret is missing.');
    } else {
      try {
        const probeToken = jwt.sign({ probe: true }, JWT_SECRET, { expiresIn: '1m' });
        jwt.verify(probeToken, JWT_SECRET);
        authChecks.push('JWT sign/verify probe succeeded.');
      } catch (error) {
        authStatus = 'down';
        authChecks.push(`JWT probe failed: ${error.message}`);
      }
    }

    const [
      tenantCount,
      activeTenantCount,
      activeUserCount,
      activeAutomationCount,
      recentAutomationFailures,
      recentAuditFailures,
    ] = await Promise.all([
      Company.countDocuments({ deletedAt: null }),
      Subscription.countDocuments({ status: { $in: ['trial', 'active'] } }),
      User.countDocuments({ isActive: true, deletedAt: null }),
      AutomationRule.countDocuments({ isActive: true }),
      AutomationLog.find({ status: 'failure' }).sort({ runAt: -1 }).limit(10).lean(),
      AuditLog.find({ status: 'failure' }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const automationStatus = recentAutomationFailures.length ? 'degraded' : 'healthy';
    const databaseStatus = mongoConnected ? 'healthy' : 'down';
    const backendStatus = mongoConnected ? 'healthy' : 'degraded';
    const overallStatus = [databaseStatus, authStatus, automationStatus].includes('down')
      ? 'down'
      : [databaseStatus, authStatus, automationStatus].includes('degraded')
        ? 'degraded'
        : 'healthy';

    const services = [
      {
        key: 'backend_api',
        label: 'Backend API',
        status: backendStatus,
        message: mongoConnected
          ? 'Express API is serving requests from the live control plane.'
          : 'API process is up, but database connectivity is degraded.',
        details: {
          uptimeSeconds: Math.round(process.uptime()),
          environment: process.env.NODE_ENV || 'development',
        },
      },
      {
        key: 'database',
        label: 'MongoDB',
        status: databaseStatus,
        message: mongoConnected
          ? 'Mongo connection is healthy.'
          : 'Mongo connection is unavailable.',
        details: {
          readyState: mongoState,
          configured: Boolean(process.env.MONGO_URI),
        },
      },
      {
        key: 'auth',
        label: 'Auth Service',
        status: authStatus,
        message:
          authStatus === 'healthy'
            ? 'JWT signing and verification are working.'
            : 'Authentication probes failed.',
        details: {
          checks: authChecks,
        },
      },
      {
        key: 'automations',
        label: 'Jobs & Automations',
        status: automationStatus,
        message: recentAutomationFailures.length
          ? 'Recent automation failures need review.'
          : 'No recent automation failures detected.',
        details: {
          activeAutomationCount,
          recentFailureCount: recentAutomationFailures.length,
        },
      },
    ];

    const issueLogs = [
      ...recentAutomationFailures.map((log) => ({
        source: 'automation',
        id: log._id,
        status: log.status,
        message: log.message || 'Automation failure recorded',
        occurredAt: log.runAt || log.createdAt,
        companyId: log.companyId || null,
      })),
      ...recentAuditFailures.map((log) => ({
        source: 'audit',
        id: log._id,
        status: log.status,
        message: log.errorMessage || `${log.action} failed`,
        occurredAt: log.createdAt,
        companyId: log.companyId || null,
      })),
    ]
      .sort((left, right) => new Date(right.occurredAt) - new Date(left.occurredAt))
      .slice(0, 20);

    return sendSuccess(res, 200, 'System health fetched successfully', {
      overallStatus,
      checkedAt: new Date().toISOString(),
      services,
      kpis: {
        tenantCount,
        activeTenantCount,
        activeUserCount,
        activeAutomationCount,
      },
      issueLogs,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch system health', error.message);
  }
};

exports.getAuditLogs = async (req, res) => {
  try {
    const query = {};
    if (req.query.tenantId) {
      query.companyId = req.query.tenantId;
    }
    if (req.query.module) {
      query.module = req.query.module;
    }
    if (req.query.action) {
      query.action = req.query.action;
    }

    const limit = Math.min(Number(req.query.limit || 100), 250);
    const logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(limit).lean();
    return sendSuccess(res, 200, 'Owner audit logs fetched successfully', { logs });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch owner audit logs', error.message);
  }
};
