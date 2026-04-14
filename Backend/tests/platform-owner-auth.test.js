const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app/createApp');
const Company = require('../models/Company');
const User = require('../models/User');
const Branch = require('../models/Branch');

jest.setTimeout(120000);

let mongoServer;
let app;
let inactiveCompanyId;
let staleTenantCompanyId;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  const dormantTenantResponse = await request(app).post('/api/auth/register/company').send({
    companyName: 'Dormant Tenant',
    email: 'dormant.admin@example.com',
    password: 'TenantPassword123!',
    name: 'Dormant Tenant Admin',
    country: 'Nepal',
  });

  expect(dormantTenantResponse.statusCode).toBe(201);
  inactiveCompanyId = String(dormantTenantResponse.body.data.user.companyId);

  await Company.findByIdAndUpdate(inactiveCompanyId, {
    isActive: false,
    isPaused: true,
    pauseReason: 'Manual platform hold',
  });

  const dormantHeadOfficeBranch = await Branch.findOne({
    companyId: inactiveCompanyId,
    isHeadOffice: true,
  }).lean();

  await User.create({
    companyId: inactiveCompanyId,
    branchId: dormantHeadOfficeBranch?._id || null,
    name: 'Platform Owner',
    email: 'platform.owner@example.com',
    password: 'OwnerPassword123!',
    role: 'super_admin',
    primaryRoleKey: 'super_admin',
    isHeadOffice: true,
    managerEnabled: true,
    isActive: true,
  });

  const activeTenantResponse = await request(app).post('/api/auth/register/company').send({
    companyName: 'Active Duplicate Tenant',
    email: 'active.duplicate.admin@example.com',
    password: 'TenantPassword123!',
    name: 'Active Duplicate Admin',
    country: 'Nepal',
  });

  expect(activeTenantResponse.statusCode).toBe(201);
  staleTenantCompanyId = String(activeTenantResponse.body.data.user.companyId);
  const activeHeadOfficeBranch = await Branch.findOne({
    companyId: staleTenantCompanyId,
    isHeadOffice: true,
  }).lean();

  await User.create({
    companyId: staleTenantCompanyId,
    branchId: activeHeadOfficeBranch?._id || null,
    name: 'Duplicate Tenant User',
    email: 'platform.owner@example.com',
    password: 'TenantDuplicatePassword123!',
    role: 'head_office_admin',
    primaryRoleKey: 'head_office_admin',
    isHeadOffice: true,
    managerEnabled: true,
    isActive: true,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Platform owner auth flow', () => {
  it('logs the platform owner in without requiring an active tenant company and restores the platform workspace', async () => {
    const agent = request.agent(app);

    const loginResponse = await agent.post('/api/auth/login').send({
      email: 'platform.owner@example.com',
      password: 'OwnerPassword123!',
      companyId: staleTenantCompanyId,
    });

    expect(loginResponse.statusCode).toBe(200);
    expect(loginResponse.body.data.redirectPath).toBe('/platform/dashboard');
    expect(loginResponse.body.data.user.workspaceZone).toBe('platform');
    expect(loginResponse.body.data.user.primaryRoleKey).toBe('super_admin');
    expect(loginResponse.body.data.user.companyId).toBeNull();
    expect(loginResponse.body.data.user.tenantId).toBeNull();

    const meResponse = await agent.get('/api/auth/me');
    expect(meResponse.statusCode).toBe(200);
    expect(meResponse.body.data.workspaceZone).toBe('platform');
    expect(meResponse.body.data.companyId).toBeNull();
    expect(meResponse.body.data.tenantId).toBeNull();

    const overviewResponse = await agent.get('/api/super-admin/overview');
    expect(overviewResponse.statusCode).toBe(200);
    expect(overviewResponse.body.data.kpis.totalTenants).toBeGreaterThanOrEqual(2);

    const tenantRouteAttempt = await agent.get('/api/leads');
    expect(tenantRouteAttempt.statusCode).toBe(403);
    expect(tenantRouteAttempt.body.message).toMatch(
      /Platform users can only access platform routes directly/i
    );
  });

  it('still blocks tenant users when their company is inactive', async () => {
    const loginResponse = await request(app).post('/api/auth/login').send({
      email: 'dormant.admin@example.com',
      password: 'TenantPassword123!',
      companyId: inactiveCompanyId,
    });

    expect(loginResponse.statusCode).toBe(401);
    expect(loginResponse.body.message).toBe('Company is inactive');
  });

  it('still rejects an invalid platform-owner password even when a stale tenant companyId is supplied', async () => {
    const loginResponse = await request(app).post('/api/auth/login').send({
      email: 'platform.owner@example.com',
      password: 'WrongOwnerPassword123!',
      companyId: staleTenantCompanyId,
    });

    expect(loginResponse.statusCode).toBe(401);
    expect(loginResponse.body.message).toBe('Invalid credentials');
  });

  it('clears the authenticated session on logout', async () => {
    const agent = request.agent(app);

    const loginResponse = await agent.post('/api/auth/login').send({
      email: 'platform.owner@example.com',
      password: 'OwnerPassword123!',
      companyId: staleTenantCompanyId,
    });

    expect(loginResponse.statusCode).toBe(200);

    const logoutResponse = await agent.post('/api/auth/logout').send({});
    expect(logoutResponse.statusCode).toBe(200);

    const meResponse = await agent.get('/api/auth/me');
    expect(meResponse.statusCode).toBe(401);
    expect(meResponse.body.message).toMatch(/Authentication required|Authorization token missing/i);
  });

  it('migrates a legacy plaintext platform password to bcrypt after a successful login', async () => {
    const headOfficeBranch = await Branch.findOne({
      companyId: inactiveCompanyId,
      isHeadOffice: true,
    }).lean();

    const legacyUser = {
      companyId: new mongoose.Types.ObjectId(inactiveCompanyId),
      branchId: headOfficeBranch?._id || null,
      name: 'Legacy Platform Owner',
      email: 'legacy.platform.owner@example.com',
      password: 'LegacyOwnerPassword123!',
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
      isHeadOffice: true,
      managerEnabled: true,
      isActive: true,
      loginAttempts: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await User.collection.insertOne(legacyUser);

    const loginResponse = await request(app).post('/api/auth/login').send({
      email: legacyUser.email,
      password: legacyUser.password,
    });

    expect(loginResponse.statusCode).toBe(200);
    expect(loginResponse.body.data.user.workspaceZone).toBe('platform');
    expect(loginResponse.body.data.redirectPath).toBe('/platform/dashboard');

    const upgradedUser = await User.findOne({ email: legacyUser.email }).select('+password');
    expect(upgradedUser.password).not.toBe(legacyUser.password);
    expect(upgradedUser.password).toMatch(/^\$2[aby]\$/);
  });
});
