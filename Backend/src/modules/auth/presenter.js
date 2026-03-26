// Auth presenters for data serialization
const User = require('../../models/User');
const Company = require('../../models/Company');

async function serializeAuthUser(user, company, options = {}) {
  if (!user) return null;

  const serialized = {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    primaryRoleKey: user.primaryRoleKey,
    isHeadOffice: user.isHeadOffice,
    managerEnabled: user.managerEnabled,
    isActive: user.isActive,
    avatar: user.avatar,
    jobTitle: user.jobTitle,
    department: user.department,
    countries: user.countries,
    permissionBundleIds: user.permissionBundleIds,
    effectiveAccess: options.effectiveAccess || user.effectiveAccess,
    branchId: user.branchId || options.branch,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastSeen: user.lastSeen,
    isOnline: user.isOnline,
  };

  if (company) {
    serialized.company = {
      id: company._id,
      name: company.name,
      companyId: company.companyId,
      isActive: company.isActive,
      subscription: company.subscription,
    };

    if (company.headOfficeBranchId) {
      const headOfficeBranch = await Branch.findById(company.headOfficeBranchId);
      serialized.company.headOfficeBranch = headOfficeBranch ? {
        id: headOfficeBranch._id,
        name: headOfficeBranch.name,
        code: headOfficeBranch.code,
      } : null;
    }
  }

  return serialized;
}

function serializeCompactUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    primaryRoleKey: user.primaryRoleKey,
    branchId: user.branchId,
    avatar: user.avatar,
    jobTitle: user.jobTitle,
    department: user.department,
    isOnline: user.isOnline,
    lastSeen: user.lastSeen,
    isHeadOffice: user.isHeadOffice,
    managerEnabled: user.managerEnabled,
    countries: user.countries,
    createdAt: user.createdAt,
  };
}

module.exports = {
  serializeAuthUser,
  serializeCompactUser,
};

