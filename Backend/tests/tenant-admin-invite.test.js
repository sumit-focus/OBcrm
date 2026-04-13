const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.EMAIL_DELIVERY_MODE = 'json';
process.env.TENANT_ADMIN_INVITE_RESEND_COOLDOWN_MINUTES = '0';
process.env.TENANT_ADMIN_INVITE_MAX_SENDS_PER_24H = '10';

const { createApp } = require('../src/app/createApp');
const Company = require('../models/Company');
const User = require('../models/User');
const Branch = require('../models/Branch');
const AuthInvite = require('../models/AuthInvite');
const EmailService = require('../utils/EmailService');
const { issueTenantAdminInvite } = require('../services/tenantAdminInvite.service');

jest.setTimeout(120000);

let mongoServer;
let app;
let platformCompanyId;
let platformToken;
let platformUser;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  const registrationResponse = await request(app).post('/api/auth/register/company').send({
    companyName: 'Platform Seed Tenant',
    email: 'platform-seed@example.com',
    password: 'Password123!',
    name: 'Platform Seed Admin',
    country: 'Nepal',
  });

  expect(registrationResponse.statusCode).toBe(201);
  platformCompanyId = String(registrationResponse.body.data.user.companyId);

  const headOfficeBranch = await Branch.findOne({
    companyId: platformCompanyId,
    isHeadOffice: true,
  }).lean();

  platformUser = await User.create({
    companyId: platformCompanyId,
    branchId: headOfficeBranch?._id || null,
    name: 'Platform Owner',
    email: 'owner@example.com',
    password: 'Password123!',
    role: 'super_admin',
    primaryRoleKey: 'super_admin',
    isHeadOffice: true,
    managerEnabled: true,
    isActive: true,
  });

  const loginResponse = await request(app).post('/api/auth/login').send({
    email: 'owner@example.com',
    password: 'Password123!',
  });

  expect(loginResponse.statusCode).toBe(200);
  platformToken = loginResponse.body.data.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Tenant admin invite provisioning flow', () => {
  it('creates the tenant, issues an invite, sends email, accepts the invite, and lands in the correct tenant workspace', async () => {
    const sendSpy = jest.spyOn(EmailService, 'send');

    const tenantCreateResponse = await request(app)
      .post('/api/super-admin/tenants')
      .set(auth(platformToken))
      .send({
        consultancy: {
          name: 'North Star Consultancy',
          email: 'ops@northstar-consultancy.com',
          country: 'Nepal',
          timezone: 'Asia/Kathmandu',
          currency: 'USD',
        },
        adminUser: {
          name: 'Tenant Owner',
          email: 'tenant.owner@example.com',
          phone: '9800000001',
        },
        plan: {
          key: 'starter',
          status: 'trial',
          billingCycle: 'monthly',
        },
      });

    expect(tenantCreateResponse.statusCode).toBe(201);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy.mock.calls[0][0]).toMatchObject({
      to: 'tenant.owner@example.com',
    });
    expect(sendSpy.mock.calls[0][0].subject).toMatch(/North Star Consultancy/);

    const createdTenantId = String(tenantCreateResponse.body.data.tenant.id);
    const invitePreviewUrl = tenantCreateResponse.body.data.adminInvite?.inviteUrl;

    expect(createdTenantId).toBeTruthy();
    expect(invitePreviewUrl).toContain('/invite/accept?token=');
    expect(tenantCreateResponse.body.data.adminInvite?.delivery?.mode).toBe('json');
    expect(tenantCreateResponse.body.data.adminInvite?.delivery?.attemptedAt).toBeTruthy();
    expect(tenantCreateResponse.body.data.adminInvite?.resendEligibility?.canResendNow).toBe(true);
    expect(tenantCreateResponse.body.data.inviteStatus).toBe('sent');
    expect(tenantCreateResponse.body.data.onboarding).toMatchObject({
      loginEmail: 'tenant.owner@example.com',
      credentialStrategy: 'password_setup_link',
      emailStatus: 'sent',
      emailMode: 'json',
      emailSent: true,
    });

    const createdCompany = await Company.findById(createdTenantId).lean();
    expect(createdCompany).toBeTruthy();
    expect(createdCompany.name).toBe('North Star Consultancy');
    expect(createdCompany.metadata?.adminOnboarding).toMatchObject({
      loginEmail: 'tenant.owner@example.com',
      credentialStrategy: 'password_setup_link',
      sendStatus: 'sent',
      emailDelivery: {
        status: 'sent',
        mode: 'json',
      },
    });

    const tenantAdmin = await User.findOne({
      companyId: createdTenantId,
      email: 'tenant.owner@example.com',
    })
      .select('+password')
      .lean();

    expect(tenantAdmin).toBeTruthy();
    expect(tenantAdmin.role).toBe('head_office_admin');
    expect(tenantAdmin.password).toBeTruthy();
    expect(tenantAdmin.password).not.toBe('Password123!');

    const inviteRecord = await AuthInvite.findOne({
      companyId: createdTenantId,
      userId: tenantAdmin._id,
    })
      .select('+tokenHash')
      .lean();

    expect(inviteRecord).toBeTruthy();
    expect(inviteRecord.usedAt).toBeFalsy();
    expect(inviteRecord.expiresAt).toBeTruthy();

    const inviteToken = new URL(invitePreviewUrl).searchParams.get('token');
    expect(inviteToken).toBeTruthy();
    expect(inviteRecord.tokenHash).not.toBe(inviteToken);

    const validateResponse = await request(app)
      .post('/api/auth/invite/validate')
      .send({ token: inviteToken });

    expect(validateResponse.statusCode).toBe(200);
    expect(validateResponse.body.data.tenantName).toBe('North Star Consultancy');
    expect(String(validateResponse.body.data.companyId)).toBe(createdTenantId);
    expect(validateResponse.body.data.email).toBe('tenant.owner@example.com');

    const duplicateTenantRegistration = await request(app).post('/api/auth/register/company').send({
      companyName: 'Duplicate Email Tenant',
      email: 'duplicate-tenant@example.com',
      password: 'Password123!',
      name: 'Duplicate Admin',
      country: 'Nepal',
    });

    expect(duplicateTenantRegistration.statusCode).toBe(201);
    const duplicateCompanyId = String(duplicateTenantRegistration.body.data.user.companyId);
    const duplicateBranch = await Branch.findOne({
      companyId: duplicateCompanyId,
      isHeadOffice: true,
    }).lean();

    await User.create({
      companyId: duplicateCompanyId,
      branchId: duplicateBranch?._id || null,
      name: 'Shared Email Duplicate',
      email: 'tenant.owner@example.com',
      password: 'DifferentPassword123!',
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      isHeadOffice: true,
      managerEnabled: true,
      isActive: true,
    });

    const ambiguousLoginResponse = await request(app).post('/api/auth/login').send({
      email: 'tenant.owner@example.com',
      password: 'DifferentPassword123!',
    });

    expect(ambiguousLoginResponse.statusCode).toBe(409);

    const activationAgent = request.agent(app);
    const acceptResponse = await activationAgent.post('/api/auth/invite/accept').send({
      token: inviteToken,
      password: 'TenantOwnerPassword123!',
    });

    expect(acceptResponse.statusCode).toBe(200);
    expect(acceptResponse.body.data.user.workspaceZone).toBe('tenant');
    expect(String(acceptResponse.body.data.user.companyId)).toBe(createdTenantId);
    expect(acceptResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/token=/)])
    );

    const meResponse = await activationAgent.get('/api/auth/me');
    expect(meResponse.statusCode).toBe(200);
    expect(String(meResponse.body.data.companyId)).toBe(createdTenantId);
    expect(meResponse.body.data.workspaceZone).toBe('tenant');

    const loginWithCompanyIdResponse = await request(app).post('/api/auth/login').send({
      email: 'tenant.owner@example.com',
      password: 'TenantOwnerPassword123!',
      companyId: createdTenantId,
    });

    expect(loginWithCompanyIdResponse.statusCode).toBe(200);
    expect(String(loginWithCompanyIdResponse.body.data.user.companyId)).toBe(createdTenantId);

    const inviteAfterUse = await request(app)
      .post('/api/auth/invite/validate')
      .send({ token: inviteToken });

    expect(inviteAfterUse.statusCode).toBe(410);

    sendSpy.mockRestore();
  });

  it('reissues tenant admin invites through resend and revokes the previous token', async () => {
    const sendSpy = jest.spyOn(EmailService, 'send');

    const tenantCreateResponse = await request(app)
      .post('/api/super-admin/tenants')
      .set(auth(platformToken))
      .send({
        consultancy: {
          name: 'Resend Ready Consultancy',
          email: 'resend-consultancy@example.com',
          country: 'Nepal',
          timezone: 'Asia/Kathmandu',
          currency: 'USD',
        },
        adminUser: {
          name: 'Resend Tenant Owner',
          email: 'tenant.resend.owner@example.com',
          phone: '9800000002',
        },
        plan: {
          key: 'starter',
          status: 'trial',
          billingCycle: 'monthly',
        },
      });

    expect(tenantCreateResponse.statusCode).toBe(201);
    const tenantId = String(tenantCreateResponse.body.data.tenant.id);
    const initialInviteUrl = tenantCreateResponse.body.data.adminInvite?.inviteUrl;
    const initialInviteToken = new URL(initialInviteUrl).searchParams.get('token');

    const initialInviteRecord = await AuthInvite.findOne({
      companyId: tenantId,
      email: 'tenant.resend.owner@example.com',
    })
      .sort({ createdAt: -1 })
      .lean();

    const resendResponse = await request(app)
      .post(`/api/super-admin/tenants/${tenantId}/admin-invite/resend`)
      .set(auth(platformToken))
      .send({});

    expect(resendResponse.statusCode).toBe(200);
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(resendResponse.body.data.adminInvite.delivery.status).toBe('sent');
    expect(resendResponse.body.data.revokedCount).toBeGreaterThanOrEqual(1);
    expect(resendResponse.body.data.status).toBe('sent');
    expect(resendResponse.body.data.replacementStatus).toBe('invite_replaced');

    const resentInviteUrl = resendResponse.body.data.adminInvite?.inviteUrl;
    const resentInviteToken = new URL(resentInviteUrl).searchParams.get('token');
    expect(resentInviteToken).toBeTruthy();
    expect(resentInviteToken).not.toBe(initialInviteToken);

    const revokedInvite = await AuthInvite.findById(initialInviteRecord._id).lean();
    expect(revokedInvite.revokedAt).toBeTruthy();

    const replacedValidateResponse = await request(app)
      .post('/api/auth/invite/validate')
      .send({ token: initialInviteToken });

    expect(replacedValidateResponse.statusCode).toBe(410);
    expect(replacedValidateResponse.body.error.state).toBe('replaced');

    const resentValidateResponse = await request(app)
      .post('/api/auth/invite/validate')
      .send({ token: resentInviteToken });

    expect(resentValidateResponse.statusCode).toBe(200);
    expect(String(resentValidateResponse.body.data.companyId)).toBe(tenantId);

    const detailResponse = await request(app)
      .get(`/api/super-admin/tenants/${tenantId}`)
      .set(auth(platformToken));

    expect(detailResponse.statusCode).toBe(200);
    expect(detailResponse.body.data.adminInvite).toBeTruthy();
    expect(detailResponse.body.data.adminInvite.state).toBe('pending');

    sendSpy.mockRestore();
  });

  it('shows a waiting state when the workspace is inactive and does not create a session', async () => {
    const tenantCreateResponse = await request(app)
      .post('/api/super-admin/tenants')
      .set(auth(platformToken))
      .send({
        consultancy: {
          name: 'Activation Hold Consultancy',
          email: 'activation-hold@example.com',
          country: 'Nepal',
          timezone: 'Asia/Kathmandu',
          currency: 'USD',
        },
        adminUser: {
          name: 'Activation Hold Admin',
          email: 'tenant.hold.owner@example.com',
          phone: '9800000003',
        },
        plan: {
          key: 'starter',
          status: 'trial',
          billingCycle: 'monthly',
        },
        activation: {
          activateWorkspace: false,
        },
      });

    expect(tenantCreateResponse.statusCode).toBe(201);

    const tenantId = String(tenantCreateResponse.body.data.tenant.id);
    const inviteToken = new URL(
      tenantCreateResponse.body.data.adminInvite.inviteUrl
    ).searchParams.get('token');

    const validateResponse = await request(app)
      .post('/api/auth/invite/validate')
      .send({ token: inviteToken });

    expect(validateResponse.statusCode).toBe(200);
    expect(validateResponse.body.data.workspaceIsActive).toBe(false);
    expect(validateResponse.body.data.workspaceState).toBe('awaiting_activation');

    const activationAgent = request.agent(app);
    const acceptResponse = await activationAgent.post('/api/auth/invite/accept').send({
      token: inviteToken,
      password: 'ActivationHoldPassword123!',
    });

    expect(acceptResponse.statusCode).toBe(200);
    expect(acceptResponse.body.data.requiresActivation).toBe(true);
    expect(acceptResponse.body.data.workspaceState).toBe('awaiting_activation');
    expect(acceptResponse.headers['set-cookie'] || []).toEqual(
      expect.arrayContaining([expect.stringMatching(/token=;/)])
    );

    const meResponse = await activationAgent.get('/api/auth/me');
    expect(meResponse.statusCode).toBe(401);

    const loginResponse = await request(app).post('/api/auth/login').send({
      email: 'tenant.hold.owner@example.com',
      password: 'ActivationHoldPassword123!',
      companyId: tenantId,
    });

    expect(loginResponse.statusCode).toBe(401);
    expect(loginResponse.body.message).toBe('Company is inactive');
  });

  it('keeps tenant creation successful when invite email delivery is degraded and persists the failure state', async () => {
    const sendSpy = jest
      .spyOn(EmailService, 'send')
      .mockRejectedValue(
        Object.assign(new Error('SMTP connection timed out'), {
          code: 'ETIMEDOUT',
          transportMode: 'smtp',
          errorMessageSafe:
            'SMTP connection timed out. Check SMTP host, port, and network reachability.',
        })
      );
    try {
      const tenantCreateResponse = await request(app)
        .post('/api/super-admin/tenants')
        .set(auth(platformToken))
        .send({
          consultancy: {
            name: 'Degraded Mail Consultancy',
            email: 'degraded-mail@example.com',
            country: 'Nepal',
            timezone: 'Asia/Kathmandu',
            currency: 'USD',
          },
          adminUser: {
            name: 'Degraded Mail Admin',
            email: 'tenant.degraded.owner@example.com',
            phone: '9800000011',
          },
          plan: {
            key: 'starter',
            status: 'trial',
            billingCycle: 'monthly',
          },
        });

      expect(tenantCreateResponse.statusCode).toBe(201);
      expect(tenantCreateResponse.body.message).toMatch(/invite email could not be delivered/i);
      expect(tenantCreateResponse.body.data.inviteStatus).toBe('failed');
      expect(tenantCreateResponse.body.data.onboarding).toMatchObject({
        loginEmail: 'tenant.degraded.owner@example.com',
        credentialStrategy: 'password_setup_link',
        emailStatus: 'failed',
        emailMode: 'smtp',
        emailSent: false,
      });
      expect(sendSpy).toHaveBeenCalledTimes(1);

      const tenantId = String(tenantCreateResponse.body.data.tenant.id);
      const createdCompany = await Company.findById(tenantId).lean();
      expect(createdCompany.metadata?.adminOnboarding).toMatchObject({
        loginEmail: 'tenant.degraded.owner@example.com',
        credentialStrategy: 'password_setup_link',
        sendStatus: 'failed',
        emailDelivery: {
          status: 'failed',
          mode: 'smtp',
          errorCode: 'ETIMEDOUT',
        },
      });

      const inviteRecord = await AuthInvite.findOne({
        companyId: tenantId,
        email: 'tenant.degraded.owner@example.com',
      }).lean();
      expect(inviteRecord).toBeTruthy();
      expect(inviteRecord.delivery.status).toBe('failed');
      expect(inviteRecord.delivery.errorCode).toBe('ETIMEDOUT');
      expect(inviteRecord.delivery.errorMessageSafe).toMatch(/SMTP connection timed out/i);
    } finally {
      sendSpy.mockRestore();
    }
  });

  it('rate limits rapid resend attempts to prevent accidental invite spam', async () => {
    process.env.TENANT_ADMIN_INVITE_RESEND_COOLDOWN_MINUTES = '15';

    try {
      const tenantCreateResponse = await request(app)
        .post('/api/super-admin/tenants')
        .set(auth(platformToken))
        .send({
          consultancy: {
            name: 'Cooldown Consultancy',
            email: 'cooldown-consultancy@example.com',
            country: 'Nepal',
            timezone: 'Asia/Kathmandu',
            currency: 'USD',
          },
          adminUser: {
            name: 'Cooldown Admin',
            email: 'tenant.cooldown.owner@example.com',
            phone: '9800000004',
          },
          plan: {
            key: 'starter',
            status: 'trial',
            billingCycle: 'monthly',
          },
        });

      expect(tenantCreateResponse.statusCode).toBe(201);

      const tenantId = String(tenantCreateResponse.body.data.tenant.id);
      const resendResponse = await request(app)
        .post(`/api/super-admin/tenants/${tenantId}/admin-invite/resend`)
        .set(auth(platformToken))
        .send({});

      expect(resendResponse.statusCode).toBe(429);
      expect(resendResponse.body.error.code).toBe('INVITE_RESEND_COOLDOWN');
    } finally {
      process.env.TENANT_ADMIN_INVITE_RESEND_COOLDOWN_MINUTES = '0';
    }
  });

  it('rejects expired invite links cleanly', async () => {
    const tenantCompany = await Company.findOne({ email: 'ops@northstar-consultancy.com' }).lean();
    const tenantAdmin = await User.findOne({
      companyId: tenantCompany._id,
      email: 'tenant.owner@example.com',
    });

    const inviteResult = await issueTenantAdminInvite({
      company: tenantCompany,
      user: tenantAdmin,
      actor: platformUser,
      source: 'test_expiry',
    });

    await AuthInvite.findByIdAndUpdate(inviteResult.invite._id, {
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const expiredValidateResponse = await request(app)
      .post('/api/auth/invite/validate')
      .send({ token: inviteResult.rawToken });

    expect(expiredValidateResponse.statusCode).toBe(410);

    const expiredAcceptResponse = await request(app)
      .post('/api/auth/invite/accept')
      .send({
        token: inviteResult.rawToken,
        password: 'AnotherPassword123!',
      });

    expect(expiredAcceptResponse.statusCode).toBe(410);
  });
});
