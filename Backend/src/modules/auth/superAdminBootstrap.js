const Company = require('../../../models/Company');
const User = require('../../../models/User');
const Branch = require('../../../models/Branch');
const { ensureCompanySaaSSetup } = require('../../../services/tenantProvisioning.service');

const readBoolean = (value, fallback = false) => {
  if (typeof value === 'undefined') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const normalizeId = (value) => String(value || '').trim();
const normalizeName = (value) => String(value || '').trim().toLowerCase();
const isPlatformOwnerUser = (user) =>
  normalizeName(user?.primaryRoleKey || user?.role) === 'super_admin';

const generateCompanyCode = () =>
  `COMP_${Math.random().toString(36).slice(2, 12).toUpperCase()}`;

const resolveCompany = async ({
  email,
  companyName,
  companyEmail,
  country,
  timezone,
  targetCompanyId = '',
}) => {
  let company = null;

  if (targetCompanyId) {
    company = await Company.findById(targetCompanyId);
  }

  if (!company && companyEmail) {
    company = await Company.findOne({ email: normalizeEmail(companyEmail) });
  }

  if (!company && companyName) {
    company = await Company.findOne({ name: companyName.trim() });
  }

  if (company) {
    return company;
  }

  return Company.create({
    companyId: generateCompanyCode(),
    name: companyName,
    email: normalizeEmail(companyEmail || email),
    country,
    timezone,
    industry: 'Education',
    subscription: {
      plan: 'enterprise',
      status: 'active',
      features: [
        'students_crm',
        'leads_management',
        'commission_tracking',
        'advanced_analytics',
        'custom_branding',
      ],
    },
    limits: {
      maxUsers: 100,
      maxStudents: 10000,
      maxCounselors: 200,
      storageGB: 100,
    },
    settings: {
      currency: 'USD',
      theme: 'light',
      primaryColor: '#0f766e',
      secondaryColor: '#0f172a',
      accentColor: '#2dd4bf',
      fontFamily: 'DM Sans',
      supportEmail: normalizeEmail(companyEmail || email),
    },
    billing: {
      billingEmail: normalizeEmail(companyEmail || email),
      companyName,
    },
    isActive: true,
  });
};

const describeCandidate = (user, company = null) => ({
  userId: String(user?._id || ''),
  companyId: String(user?.companyId || ''),
  email: user?.email || '',
  role: user?.role || '',
  primaryRoleKey: user?.primaryRoleKey || '',
  companyName: company?.name || '',
  companyEmail: company?.email || '',
});

const loadCandidateCompanies = async (matchedUsers = []) => {
  const companyIds = Array.from(
    new Set(matchedUsers.map((user) => normalizeId(user?.companyId)).filter(Boolean))
  );

  if (!companyIds.length) {
    return new Map();
  }

  const companies = await Company.find({ _id: { $in: companyIds } })
    .select('name email')
    .lean();

  return new Map(companies.map((company) => [normalizeId(company._id), company]));
};

const buildAmbiguousUserError = (email, matchedUsers, companyMap) => {
  const candidates = matchedUsers.map((user) =>
    describeCandidate(user, companyMap.get(normalizeId(user.companyId)) || null)
  );

  return new Error(
    `Multiple users exist with email ${email}. Set SUPERADMIN_TARGET_USER_ID or SUPERADMIN_TARGET_COMPANY_ID to select the correct platform record safely. Candidates: ${JSON.stringify(candidates)}`
  );
};

const resolveExistingSuperAdminUser = async ({
  email,
  matchedUsers = [],
  companyName = '',
  companyEmail = '',
  targetCompanyId = '',
  targetUserId = '',
} = {}) => {
  if (!matchedUsers.length) {
    return null;
  }

  if (matchedUsers.length === 1) {
    return matchedUsers[0];
  }

  const companyMap = await loadCandidateCompanies(matchedUsers);
  const normalizedTargetUserId = normalizeId(targetUserId);

  if (normalizedTargetUserId) {
    const exactUserMatches = matchedUsers.filter(
      (user) => normalizeId(user?._id) === normalizedTargetUserId
    );

    if (exactUserMatches.length === 1) {
      return exactUserMatches[0];
    }

    throw new Error(
      `SUPERADMIN_TARGET_USER_ID=${normalizedTargetUserId} did not match a user with email ${email}.`
    );
  }

  const normalizedTargetCompanyId = normalizeId(targetCompanyId);
  if (normalizedTargetCompanyId) {
    const companyMatches = matchedUsers.filter(
      (user) => normalizeId(user?.companyId) === normalizedTargetCompanyId
    );

    if (companyMatches.length === 1) {
      return companyMatches[0];
    }

    if (companyMatches.length > 1) {
      const platformMatches = companyMatches.filter((user) => isPlatformOwnerUser(user));
      if (platformMatches.length === 1) {
        return platformMatches[0];
      }

      throw new Error(
        `Multiple users with email ${email} exist inside SUPERADMIN_TARGET_COMPANY_ID=${normalizedTargetCompanyId}. Set SUPERADMIN_TARGET_USER_ID to choose the exact record.`
      );
    }

    return null;
  }

  const platformOwnerMatches = matchedUsers.filter((user) => isPlatformOwnerUser(user));
  if (platformOwnerMatches.length === 1) {
    return platformOwnerMatches[0];
  }

  const normalizedCompanyName = normalizeName(companyName);
  const normalizedCompanyEmail = normalizeEmail(companyEmail);
  const configuredCompanyMatches = matchedUsers.filter((user) => {
    const company = companyMap.get(normalizeId(user?.companyId)) || null;
    if (!company) {
      return false;
    }

    const companyNameMatches =
      normalizedCompanyName && normalizeName(company.name) === normalizedCompanyName;
    const companyEmailMatches =
      normalizedCompanyEmail && normalizeEmail(company.email) === normalizedCompanyEmail;

    return companyNameMatches || companyEmailMatches;
  });

  if (configuredCompanyMatches.length === 1) {
    return configuredCompanyMatches[0];
  }

  throw buildAmbiguousUserError(email, matchedUsers, companyMap);
};

const getSuperAdminBootstrapConfig = (env = process.env) => {
  const email = normalizeEmail(env.SUPERADMIN_EMAIL);
  if (!email) {
    return null;
  }

  return {
    email,
    password: env.SUPERADMIN_PASSWORD || '',
    name: env.SUPERADMIN_NAME || 'Super Admin',
    companyName: env.SUPERADMIN_COMPANY_NAME || 'Trust Education Foundation',
    companyEmail: env.SUPERADMIN_COMPANY_EMAIL || email,
    country: env.SUPERADMIN_COUNTRY || 'Nepal',
    timezone: env.SUPERADMIN_TIMEZONE || 'Asia/Kathmandu',
    resetPassword: readBoolean(env.SUPERADMIN_RESET_PASSWORD, false),
    allowRoleUpgrade: readBoolean(env.SUPERADMIN_ALLOW_ROLE_UPGRADE, false),
    targetCompanyId: env.SUPERADMIN_TARGET_COMPANY_ID || '',
    targetUserId: env.SUPERADMIN_TARGET_USER_ID || '',
  };
};

const shouldBootstrapSuperAdminOnStartup = (env = process.env) => {
  const config = getSuperAdminBootstrapConfig(env);
  if (!config) {
    return false;
  }

  return readBoolean(env.SUPERADMIN_BOOTSTRAP_ON_STARTUP, false);
};

const bootstrapSuperAdmin = async ({
  email,
  password = '',
  name = 'Super Admin',
  companyName = 'Trust Education Foundation',
  companyEmail = email,
  country = 'Nepal',
  timezone = 'Asia/Kathmandu',
  resetPassword = false,
  allowRoleUpgrade = false,
  targetCompanyId = '',
  targetUserId = '',
}) => {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    throw new Error('SUPERADMIN_EMAIL is required.');
  }

  const matchedUsers = await User.find({ email: normalizedEmail }).select('+password');

  let company = null;
  let user = await resolveExistingSuperAdminUser({
    email: normalizedEmail,
    matchedUsers,
    companyName,
    companyEmail,
    targetCompanyId,
    targetUserId,
  });

  if (user) {
    company = await Company.findById(user.companyId);
    if (!company) {
      throw new Error(
        `Existing user ${normalizedEmail} is linked to a missing company. Repair the tenant before continuing.`
      );
    }
  } else {
    company = await resolveCompany({
      email: normalizedEmail,
      companyName,
      companyEmail,
      country,
      timezone,
      targetCompanyId,
    });
  }

  await ensureCompanySaaSSetup(company._id);
  const headOfficeBranch = await Branch.findOne({
    companyId: company._id,
    isHeadOffice: true,
  });

  if (!headOfficeBranch) {
    throw new Error('Head Office branch could not be created for the tenant.');
  }

  let action = 'verified';

  if (!user) {
    if (!password) {
      throw new Error('SUPERADMIN_PASSWORD is required when creating a new super admin.');
    }

    user = new User({
      companyId: company._id,
      branchId: headOfficeBranch._id,
      name,
      email: normalizedEmail,
      password,
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
      isHeadOffice: true,
      managerEnabled: true,
      isActive: true,
      loginAttempts: 0,
      lockUntil: null,
    });

    await user.save();
    action = 'created';
  } else {
    if (user.role !== 'super_admin' && !allowRoleUpgrade) {
      throw new Error(
        `User ${normalizedEmail} already exists with role ${user.role}. Set SUPERADMIN_ALLOW_ROLE_UPGRADE=true to elevate this user safely.`
      );
    }

    user.name = name;
    user.companyId = company._id;
    user.branchId = headOfficeBranch._id;
    user.role = 'super_admin';
    user.primaryRoleKey = 'super_admin';
    user.isHeadOffice = true;
    user.managerEnabled = true;
    user.isActive = true;
    user.loginAttempts = 0;
    user.lockUntil = null;

    if (resetPassword) {
      if (!password) {
        throw new Error(
          'SUPERADMIN_PASSWORD is required when SUPERADMIN_RESET_PASSWORD=true.'
        );
      }

      user.password = password;
      action = 'reset_password';
    } else if (user.role !== 'super_admin') {
      action = 'upgraded';
    }

    await user.save();
  }

  company.owner = user._id;
  company.headOfficeBranchId = headOfficeBranch._id;
  await company.save();

  return {
    action,
    companyId: String(company._id),
    companyName: company.name,
    email: normalizedEmail,
  };
};

module.exports = {
  bootstrapSuperAdmin,
  getSuperAdminBootstrapConfig,
  shouldBootstrapSuperAdminOnStartup,
};
