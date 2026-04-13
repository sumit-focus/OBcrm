const Branch = require('../../../models/Branch');
const { buildEffectiveAccess } = require('../../../services/accessControl.service');
const {
  isPlatformOwnerRole,
  isPlatformWorkspaceRole,
  resolveCanonicalRole,
  resolveWorkspaceZone,
} = require('../../../utils/workspaceRoles');

const normalizeBranch = (branchValue) => {
  if (!branchValue) {
    return null;
  }

  if (branchValue.name || branchValue.code || typeof branchValue.isHeadOffice !== 'undefined') {
    return {
      _id: branchValue._id || branchValue.id || branchValue,
      name: branchValue.name || '',
      code: branchValue.code || '',
      isHeadOffice: Boolean(branchValue.isHeadOffice),
    };
  }

  return null;
};

const serializeAuthUser = async (user, company = null, options = {}) => {
  const branch =
    normalizeBranch(options.branch || user.branchId) ||
    (user.branchId
      ? await Branch.findById(user.branchId).select('name code isHeadOffice').lean()
      : null);
  const effectiveAccess = options.effectiveAccess || (await buildEffectiveAccess(user));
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
  const branchId = isPlatformWorkspaceUser ? null : user.branchId || null;
  const serializedBranch = isPlatformWorkspaceUser ? null : branch;
  const serializedSubscription = isPlatformWorkspaceUser ? null : subscription;
  const featureAccess = isPlatformWorkspaceUser
    ? {}
    : subscription?.featureAccess || company?.subscription?.featureAccess || {};

  return {
    _id: user._id,
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isSuperAdmin: isPlatformOwnerRole(...roleCandidates),
    primaryRoleKey: effectiveAccess.roleKey,
    roleName: effectiveAccess.roleName,
    canonicalRole: resolveCanonicalRole(effectiveAccess.roleKey, user.primaryRoleKey, user.role),
    workspaceZone,
    companyId: tenantScopedCompanyId,
    tenantId: tenantScopedCompanyId,
    branchId,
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

const serializeCompactUser = (user) => ({
  _id: user._id,
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  primaryRoleKey: user.primaryRoleKey || user.role,
  branchId: user.branchId?._id || user.branchId || null,
  branch: normalizeBranch(user.branchId),
  avatar: user.avatar || '',
  jobTitle: user.jobTitle || '',
  department: user.department || '',
  isOnline: Boolean(user.isOnline),
  lastSeen: user.lastSeen || null,
  isHeadOffice: Boolean(user.isHeadOffice),
  managerEnabled: Boolean(user.managerEnabled),
  countries: Array.isArray(user.countries) ? user.countries : [],
  createdAt: user.createdAt || null,
});

module.exports = {
  normalizeBranch,
  serializeAuthUser,
  serializeCompactUser,
};
