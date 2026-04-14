const bcrypt = require('bcrypt');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-super-admin-bootstrap';
process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app/createApp');
const { bootstrapSuperAdmin } = require('../src/modules/auth/superAdminBootstrap');
const User = require('../models/User');
const Branch = require('../models/Branch');
const Company = require('../models/Company');

jest.setTimeout(120000);

let mongoServer;
let app;

const registerCompany = async ({
  companyName,
  email,
  password = 'TenantPassword123!',
  name,
}) => {
  const response = await request(app).post('/api/auth/register/company').send({
    companyName,
    email,
    password,
    name,
    country: 'Nepal',
  });

  expect(response.statusCode).toBe(201);
  return response.body.data.user.companyId;
};

const createDuplicateUser = async ({
  companyId,
  email,
  password,
  role = 'head_office_admin',
  primaryRoleKey = role,
  name = 'Duplicate User',
}) => {
  const headOfficeBranch = await Branch.findOne({
    companyId,
    isHeadOffice: true,
  }).lean();

  const user = new User({
    companyId,
    branchId: headOfficeBranch?._id || null,
    name,
    email,
    password,
    role,
    primaryRoleKey,
    isHeadOffice: true,
    managerEnabled: true,
    isActive: true,
  });

  await user.save();
  return user;
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('bootstrapSuperAdmin', () => {
  it('repairs the existing platform-owner record when a stale tenant duplicate shares the same email', async () => {
    const platformCompanyId = await registerCompany({
      companyName: 'Bootstrap Platform Tenant',
      email: 'bootstrap.platform.tenant@example.com',
      name: 'Platform Tenant Admin',
    });
    const duplicateTenantCompanyId = await registerCompany({
      companyName: 'Bootstrap Duplicate Tenant',
      email: 'bootstrap.duplicate.tenant@example.com',
      name: 'Duplicate Tenant Admin',
    });

    await createDuplicateUser({
      companyId: duplicateTenantCompanyId,
      email: 'platform.owner.bootstrap@example.com',
      password: 'TenantDuplicatePassword123!',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      name: 'Tenant Duplicate Owner',
    });

    const platformOwner = await createDuplicateUser({
      companyId: platformCompanyId,
      email: 'platform.owner.bootstrap@example.com',
      password: 'OriginalPlatformPassword123!',
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
      name: 'Platform Owner',
    });

    const result = await bootstrapSuperAdmin({
      email: 'platform.owner.bootstrap@example.com',
      password: 'RecoveredPlatformPassword123!',
      name: 'Recovered Platform Owner',
      companyName: 'Bootstrap Platform Tenant',
      companyEmail: 'bootstrap.platform.tenant@example.com',
      resetPassword: true,
    });

    expect(result.action).toBe('reset_password');

    const repairedOwner = await User.findById(platformOwner._id).select('+password');
    const staleTenantUser = await User.findOne({
      companyId: duplicateTenantCompanyId,
      email: 'platform.owner.bootstrap@example.com',
    }).select('+password');

    expect(repairedOwner.role).toBe('super_admin');
    expect(repairedOwner.primaryRoleKey).toBe('super_admin');
    expect(await bcrypt.compare('RecoveredPlatformPassword123!', repairedOwner.password)).toBe(true);
    expect(await bcrypt.compare('RecoveredPlatformPassword123!', staleTenantUser.password)).toBe(
      false
    );
  });

  it('upgrades the explicitly targeted duplicate user when multiple tenants share the same email', async () => {
    const sourceCompanyId = await registerCompany({
      companyName: 'Bootstrap Source Tenant',
      email: 'bootstrap.source.tenant@example.com',
      name: 'Source Tenant Admin',
    });
    const targetCompanyId = await registerCompany({
      companyName: 'Bootstrap Target Tenant',
      email: 'bootstrap.target.tenant@example.com',
      name: 'Target Tenant Admin',
    });

    await createDuplicateUser({
      companyId: sourceCompanyId,
      email: 'upgrade.bootstrap@example.com',
      password: 'SourceTenantPassword123!',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      name: 'Source Duplicate User',
    });

    const targetUser = await createDuplicateUser({
      companyId: targetCompanyId,
      email: 'upgrade.bootstrap@example.com',
      password: 'TargetTenantPassword123!',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      name: 'Target Duplicate User',
    });

    const result = await bootstrapSuperAdmin({
      email: 'upgrade.bootstrap@example.com',
      password: 'UpgradedPlatformPassword123!',
      name: 'Target Platform Owner',
      companyName: 'Bootstrap Target Tenant',
      companyEmail: 'bootstrap.target.tenant@example.com',
      resetPassword: true,
      allowRoleUpgrade: true,
      targetCompanyId: String(targetCompanyId),
    });

    expect(result.action).toBe('reset_password');

    const upgradedUser = await User.findById(targetUser._id).select('+password');
    expect(upgradedUser.role).toBe('super_admin');
    expect(upgradedUser.primaryRoleKey).toBe('super_admin');
    expect(await bcrypt.compare('UpgradedPlatformPassword123!', upgradedUser.password)).toBe(true);

    const upgradedCompany = await Company.findById(targetCompanyId).lean();
    expect(String(upgradedCompany.owner)).toBe(String(targetUser._id));
  });

  it('refuses ambiguous duplicate upgrades when no target record is specified', async () => {
    const companyAId = await registerCompany({
      companyName: 'Bootstrap Ambiguous Tenant A',
      email: 'bootstrap.ambiguous.a@example.com',
      name: 'Ambiguous Tenant A',
    });
    const companyBId = await registerCompany({
      companyName: 'Bootstrap Ambiguous Tenant B',
      email: 'bootstrap.ambiguous.b@example.com',
      name: 'Ambiguous Tenant B',
    });

    await createDuplicateUser({
      companyId: companyAId,
      email: 'ambiguous.bootstrap@example.com',
      password: 'TenantAPassword123!',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      name: 'Ambiguous User A',
    });

    await createDuplicateUser({
      companyId: companyBId,
      email: 'ambiguous.bootstrap@example.com',
      password: 'TenantBPassword123!',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      name: 'Ambiguous User B',
    });

    await expect(
      bootstrapSuperAdmin({
        email: 'ambiguous.bootstrap@example.com',
        password: 'ShouldNotBeApplied123!',
        name: 'Ambiguous Platform Owner',
        companyName: 'No Matching Bootstrap Tenant',
        companyEmail: 'no-matching-bootstrap-tenant@example.com',
        resetPassword: true,
        allowRoleUpgrade: true,
      })
    ).rejects.toThrow(/SUPERADMIN_TARGET_USER_ID|SUPERADMIN_TARGET_COMPANY_ID/i);
  });
});
