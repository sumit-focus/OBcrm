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

const generateCompanyCode = () =>
  `COMP_${Math.random().toString(36).slice(2, 12).toUpperCase()}`;

const resolveCompany = async ({
  email,
  companyName,
  companyEmail,
  country,
  timezone,
}) => {
  let company = null;

  if (process.env.SUPERADMIN_TARGET_COMPANY_ID) {
    company = await Company.findById(process.env.SUPERADMIN_TARGET_COMPANY_ID);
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
  };
};

const shouldBootstrapSuperAdminOnStartup = (env = process.env) => {
  const config = getSuperAdminBootstrapConfig(env);
  if (!config) {
    return false;
  }

  return !['0', 'false', 'no', 'off'].includes(
    String(env.SUPERADMIN_BOOTSTRAP_ON_STARTUP || '')
      .trim()
      .toLowerCase()
  );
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
}) => {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    throw new Error('SUPERADMIN_EMAIL is required.');
  }

  const matchedUsers = await User.find({ email: normalizedEmail }).select('+password');

  if (matchedUsers.length > 1) {
    throw new Error(
      `Multiple users exist with email ${normalizedEmail}. Resolve duplicates manually before bootstrapping.`
    );
  }

  let company = null;
  let user = matchedUsers[0] || null;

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
