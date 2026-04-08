#!/usr/bin/env node
/* eslint-disable no-console */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const mongoose = require('mongoose');

const Company = require('../models/Company');
const User = require('../models/User');
const Branch = require('../models/Branch');
const { ensureCompanySaaSSetup } = require('../services/tenantProvisioning.service');

const requiredEnv = (key) => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} is required.`);
  }
  return value;
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const isProduction = (process.env.NODE_ENV || 'development') === 'production';

const generateCompanyCode = (prefix) =>
  `COMP_${String(prefix || 'DEMO')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')}`;

const DEMO_PASSWORD = (() => {
  const configuredPassword = process.env.VALIDATION_USER_PASSWORD;
  if (configuredPassword) {
    return configuredPassword;
  }

  if (isProduction) {
    throw new Error(
      'VALIDATION_USER_PASSWORD is required when NODE_ENV=production.'
    );
  }

  return 'Trust@2026!';
})();

const DEFAULT_FEATURES = [
  'students_crm',
  'leads_management',
  'commission_tracking',
  'advanced_analytics',
  'custom_branding',
];

const TENANTS = [
  {
    key: 'TRUST_DEMO',
    companyName: 'Trust Education Demo',
    companyEmail: 'ops@trusteducationdemo.com',
    country: 'Nepal',
    timezone: 'Asia/Kathmandu',
    users: [
      {
        email: 'tenant.admin@trusteducationdemo.com',
        name: 'Tenant Admin',
        role: 'admin',
        primaryRoleKey: 'head_office_admin',
        isHeadOffice: true,
        managerEnabled: true,
      },
      {
        email: 'frontdesk@trusteducationdemo.com',
        name: 'Demo Frontdesk',
        role: 'frontdesk',
        primaryRoleKey: 'frontdesk',
      },
    ],
  },
  {
    key: 'NORTHSTAR_DEMO',
    companyName: 'North Star Education Demo',
    companyEmail: 'ops@northstaredu-demo.com',
    country: 'Nepal',
    timezone: 'Asia/Kathmandu',
    users: [
      {
        email: 'tenant.admin@northstaredu-demo.com',
        name: 'North Star Admin',
        role: 'admin',
        primaryRoleKey: 'head_office_admin',
        isHeadOffice: true,
        managerEnabled: true,
      },
    ],
  },
];

const ensureCompany = async (config) => {
  const companyId = generateCompanyCode(config.key);
  let company =
    (await Company.findOne({ companyId })) ||
    (await Company.findOne({ email: normalizeEmail(config.companyEmail) })) ||
    (await Company.findOne({ name: config.companyName }));

  if (!company) {
    company = new Company({
      companyId,
      name: config.companyName,
      email: normalizeEmail(config.companyEmail),
      industry: 'Education',
      country: config.country,
      timezone: config.timezone,
      subscription: {
        plan: 'enterprise',
        status: 'active',
        features: DEFAULT_FEATURES,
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
        supportEmail: normalizeEmail(config.companyEmail),
        transferApprovalRequired: false,
        branchVisibilityMode: 'isolated',
        entityNaming: {
          consultancyLabel: 'Client',
          testPrepLabel: 'Student',
        },
      },
      billing: {
        companyName: config.companyName,
        billingEmail: normalizeEmail(config.companyEmail),
      },
      isActive: true,
    });
  } else {
    company.companyId = companyId;
    company.name = config.companyName;
    company.email = normalizeEmail(config.companyEmail);
    company.country = config.country;
    company.timezone = config.timezone;
    company.industry = 'Education';
    company.isActive = true;
    company.isPaused = false;
    company.subscription = {
      ...(company.subscription || {}),
      plan: 'enterprise',
      status: 'active',
      features: DEFAULT_FEATURES,
    };
    company.limits = {
      ...(company.limits || {}),
      maxUsers: 100,
      maxStudents: 10000,
      maxCounselors: 200,
      storageGB: 100,
    };
    company.settings = {
      ...(company.settings || {}),
      currency: 'USD',
      theme: 'light',
      primaryColor: company.settings?.primaryColor || '#0f766e',
      secondaryColor: company.settings?.secondaryColor || '#0f172a',
      accentColor: company.settings?.accentColor || '#2dd4bf',
      fontFamily: company.settings?.fontFamily || 'DM Sans',
      supportEmail: normalizeEmail(config.companyEmail),
      transferApprovalRequired:
        typeof company.settings?.transferApprovalRequired === 'boolean'
          ? company.settings.transferApprovalRequired
          : false,
      branchVisibilityMode: company.settings?.branchVisibilityMode || 'isolated',
      entityNaming: {
        consultancyLabel:
          company.settings?.entityNaming?.consultancyLabel || 'Client',
        testPrepLabel:
          company.settings?.entityNaming?.testPrepLabel || 'Student',
      },
    };
  }

  await company.save();
  await ensureCompanySaaSSetup(company._id);
  return company;
};

const ensureHeadOffice = async (companyId) => {
  const headOffice = await Branch.findOne({ companyId, isHeadOffice: true });
  if (!headOffice) {
    throw new Error(`Head Office branch missing for company ${companyId}.`);
  }
  return headOffice;
};

const upsertUser = async ({ companyId, branchId, userConfig }) => {
  const email = normalizeEmail(userConfig.email);
  let user = await User.findOne({ companyId, email }).select('+password');

  if (!user) {
    user = new User({ companyId, email });
  }

  user.name = userConfig.name;
  user.companyId = companyId;
  user.branchId = branchId;
  user.accessibleBranchIds = [branchId];
  user.additionalBranchIds = [];
  user.role = userConfig.role;
  user.primaryRoleKey = userConfig.primaryRoleKey;
  user.isHeadOffice = Boolean(userConfig.isHeadOffice);
  user.managerEnabled = Boolean(userConfig.managerEnabled);
  user.isActive = true;
  user.loginAttempts = 0;
  user.lockUntil = null;
  user.password = DEMO_PASSWORD;

  await user.save();
  return user;
};

async function run() {
  await mongoose.connect(requiredEnv('MONGO_URI'));

  try {
    const result = [];

    for (const tenantConfig of TENANTS) {
      const company = await ensureCompany(tenantConfig);
      const headOffice = await ensureHeadOffice(company._id);
      const createdUsers = [];

      for (const userConfig of tenantConfig.users) {
        const user = await upsertUser({
          companyId: company._id,
          branchId: headOffice._id,
          userConfig,
        });
        createdUsers.push({
          email: user.email,
          role: user.role,
          primaryRoleKey: user.primaryRoleKey,
          isActive: user.isActive,
        });
      }

      const ownerEmail = normalizeEmail(tenantConfig.users[0].email);
      const owner = await User.findOne({ companyId: company._id, email: ownerEmail });
      company.owner = owner?._id || company.owner;
      company.headOfficeBranchId = headOffice._id;
      await company.save();

      result.push({
        companyId: company.companyId,
        companyName: company.name,
        users: createdUsers,
      });
    }

    console.log(
      JSON.stringify(
        {
          success: true,
          password: isProduction ? '[hidden]' : DEMO_PASSWORD,
          tenants: result,
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(`Validation user bootstrap failed: ${error.message}`);
  if (error.stack) {
    console.error(error.stack);
  }
  process.exit(1);
});
