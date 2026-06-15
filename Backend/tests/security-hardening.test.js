const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-security-hardening';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'https://obcrms-frontend.vercel.app';
process.env.FRONTEND_URLS = 'https://trusted-preview.example.com';
process.env.EMAIL_DELIVERY_MODE = 'json';
process.env.TENANT_ADMIN_INVITE_RESEND_COOLDOWN_MINUTES = '0';
process.env.TENANT_ADMIN_INVITE_MAX_SENDS_PER_24H = '10';

const { createApp } = require('../src/app/createApp');
const { buildOriginList, isOriginAllowed } = require('../utils/origins');
const {
  shouldBootstrapSuperAdminOnStartup,
} = require('../src/modules/auth/superAdminBootstrap');
const {
  commitOnboardingBatch,
  createOnboardingBatchPreview,
} = require('../services/platformOnboardingImport.service');
const User = require('../models/User');
const Company = require('../models/Company');
const PortalCredential = require('../models/PortalCredential');
const OnboardingImportRow = require('../models/OnboardingImportRow');

jest.setTimeout(120000);

const TRUSTED_ORIGIN = 'https://obcrms-frontend.vercel.app';

let mongoServer;
let app;
let companyId;
let loginEmail;
let loginPassword;
let actorUser;

const buildImportCsv = ({ tenantAdminPassword = '', counsellorPassword = '' } = {}) =>
  [
    [
      'section',
      'name',
      'code',
      'email',
      'plan',
      'status',
      'onboardingStatus',
      'country',
      'timezone',
      'currency',
      'city',
      'contactNumber',
      'isHeadOffice',
      'password',
      'role',
      'branchCode',
    ].join(','),
    [
      'tenant_profile',
      'Secure Import Tenant',
      'TEN-SECURE',
      'secure-import@example.com',
      'starter',
      'active',
      'in_progress',
      'Nepal',
      'Asia/Kathmandu',
      'USD',
      '',
      '',
      '',
      '',
      '',
      '',
    ].join(','),
    [
      'branches',
      'Kathmandu Head Office',
      'KTM-HO',
      'ktm-head@example.com',
      '',
      '',
      '',
      'Nepal',
      '',
      '',
      'Kathmandu',
      '+977-9800000010',
      'yes',
      '',
      '',
      '',
    ].join(','),
    [
      'users',
      'Imported Admin',
      '',
      'imported.admin@example.com',
      '',
      'active',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      tenantAdminPassword,
      'TENANT_ADMIN',
      'KTM-HO',
    ].join(','),
    [
      'users',
      'Imported Counsellor',
      '',
      'imported.counsellor@example.com',
      '',
      'active',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      counsellorPassword,
      'COUNSELLOR',
      'KTM-HO',
    ].join(','),
  ].join('\n');

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'production' }));

  loginEmail = 'security.owner@example.com';
  loginPassword = 'OwnerPassword123!';

  const registrationResponse = await request(app)
    .post('/api/auth/register/company')
    .set('Origin', TRUSTED_ORIGIN)
    .send({
      companyName: 'Security Tenant',
      email: loginEmail,
      password: loginPassword,
      name: 'Security Owner',
      country: 'Nepal',
    });

  expect(registrationResponse.statusCode).toBe(201);
  companyId = String(registrationResponse.body.data.user.companyId);
  actorUser = await User.findOne({ email: loginEmail });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('CORS and trusted-origin hardening', () => {
  it('allows only explicit trusted origins in production', () => {
    const allowedOrigins = buildOriginList({
      nodeEnv: 'production',
      env: {
        FRONTEND_URL: 'https://obcrms-frontend.vercel.app',
        FRONTEND_URLS: 'https://trusted-preview.example.com',
        SOCKET_ORIGIN: 'https://socket-client.example.com',
      },
    });

    expect(allowedOrigins).toEqual(
      expect.arrayContaining([
        'https://obcrms-frontend.vercel.app',
        'https://trusted-preview.example.com',
        'https://socket-client.example.com',
      ])
    );
    expect(allowedOrigins).not.toEqual(expect.arrayContaining(['https://*.vercel.app']));
    expect(allowedOrigins).not.toEqual(expect.arrayContaining(['http://localhost:3000']));
    expect(isOriginAllowed('https://obcrms-frontend.vercel.app', allowedOrigins)).toBe(true);
    expect(isOriginAllowed('https://evil-preview.vercel.app', allowedOrigins)).toBe(false);
  });

  it('blocks cross-site state-changing cookie traffic from untrusted origins', async () => {
    const loginResponse = await request(app)
      .post('/api/auth/login')
      .set('Origin', TRUSTED_ORIGIN)
      .set('X-Forwarded-For', '203.0.113.10')
      .send({
        email: loginEmail,
        password: loginPassword,
        companyId,
      });

    expect(loginResponse.statusCode).toBe(200);
    expect(loginResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/token=/)])
    );

    const blockedLogout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', loginResponse.headers['set-cookie'])
      .set('Origin', 'https://evil-preview.vercel.app')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({});

    expect(blockedLogout.statusCode).toBe(403);
    expect(blockedLogout.body.message).toMatch(
      /(origin is not trusted|cors: origin .* not allowed)/i
    );

    const allowedLogout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', loginResponse.headers['set-cookie'])
      .set('Origin', TRUSTED_ORIGIN)
      .set('X-Forwarded-For', '203.0.113.12')
      .send({});

    expect(allowedLogout.statusCode).toBe(200);
  });
});

describe('Staff auth abuse protection', () => {
  it('resets accumulated login attempts after a successful login', async () => {
    await User.findOneAndUpdate(
      { email: loginEmail, companyId },
      {
        $set: {
          loginAttempts: 3,
          lockUntil: null,
        },
      }
    );

    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', TRUSTED_ORIGIN)
      .set('X-Forwarded-For', '203.0.113.20')
      .send({
        email: loginEmail,
        password: loginPassword,
        companyId,
      });

    expect(response.statusCode).toBe(200);

    const refreshedUser = await User.findOne({ email: loginEmail, companyId });
    expect(refreshedUser.loginAttempts).toBe(0);
    expect(refreshedUser.lockUntil || null).toBeNull();
  });

  it('locks the account after repeated failed passwords', async () => {
    await User.findOneAndUpdate(
      { email: loginEmail, companyId },
      {
        $set: {
          loginAttempts: 0,
          lockUntil: null,
        },
      }
    );

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .set('Origin', TRUSTED_ORIGIN)
        .set('X-Forwarded-For', '203.0.113.30')
        .send({
          email: loginEmail,
          password: 'WrongPassword123!',
          companyId,
        });

      expect(response.statusCode).toBe(401);
    }

    const lockedResponse = await request(app)
      .post('/api/auth/login')
      .set('Origin', TRUSTED_ORIGIN)
      .set('X-Forwarded-For', '203.0.113.30')
      .send({
        email: loginEmail,
        password: 'WrongPassword123!',
        companyId,
      });

    expect(lockedResponse.statusCode).toBe(429);
    expect(lockedResponse.body.message).toMatch(/too many failed login attempts/i);

    const lockedUser = await User.findOne({ email: loginEmail, companyId });
    expect(lockedUser.loginAttempts).toBe(5);
    expect(lockedUser.lockUntil).toBeTruthy();
  });

  it('rate limits repeated login attempts from the same IP', async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .set('Origin', TRUSTED_ORIGIN)
        .set('X-Forwarded-For', '203.0.113.40')
        .send({
          email: `unknown-${attempt}@example.com`,
          password: 'WrongPassword123!',
        });

      expect(response.statusCode).toBe(401);
    }

    const rateLimitedResponse = await request(app)
      .post('/api/auth/login')
      .set('Origin', TRUSTED_ORIGIN)
      .set('X-Forwarded-For', '203.0.113.40')
      .send({
        email: 'unknown-rate-limited@example.com',
        password: 'WrongPassword123!',
      });

    expect(rateLimitedResponse.statusCode).toBe(429);
    expect(rateLimitedResponse.body.message).toMatch(/too many login attempts/i);
  });
});

describe('Portal auth abuse protection', () => {
  it('locks portal credentials after repeated failed passwords', async () => {
    const portalCredential = await PortalCredential.create({
      companyId,
      subjectType: 'student',
      subjectId: new mongoose.Types.ObjectId(),
      email: 'student.portal@example.com',
      passwordHash: 'PortalPassword123!',
      isActive: true,
    });

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await request(app)
        .post('/api/portal/student/login')
        .set('Origin', TRUSTED_ORIGIN)
        .set('X-Forwarded-For', '203.0.113.50')
        .send({
          email: portalCredential.email,
          password: 'WrongPortalPassword123!',
          companyId,
        });

      expect(response.statusCode).toBe(401);
    }

    const lockedResponse = await request(app)
      .post('/api/portal/student/login')
      .set('Origin', TRUSTED_ORIGIN)
      .set('X-Forwarded-For', '203.0.113.50')
      .send({
        email: portalCredential.email,
        password: 'WrongPortalPassword123!',
        companyId,
      });

    expect(lockedResponse.statusCode).toBe(429);
    expect(lockedResponse.body.message).toMatch(/too many failed portal login attempts/i);

    const updatedCredential = await PortalCredential.findById(portalCredential._id).select(
      '+passwordHash'
    );
    expect(updatedCredential.loginAttempts).toBe(5);
    expect(updatedCredential.lockUntil).toBeTruthy();
  });
});

describe('Onboarding import password hardening', () => {
  it('rejects non-admin imported users that omit a password', async () => {
    const preview = await createOnboardingBatchPreview({
      file: {
        originalname: 'onboarding.csv',
        buffer: Buffer.from(
          buildImportCsv({
            tenantAdminPassword: '',
            counsellorPassword: '',
          })
        ),
      },
      actorUserId: actorUser._id,
    });

    expect(preview.validation.errorRows).toBeGreaterThan(0);
    expect(preview.validation.warningRows).toBeGreaterThan(0);

    const importedRows = await OnboardingImportRow.find({ batchId: preview.batch._id }).lean();
    const counsellorRow = importedRows.find(
      (row) => row.normalizedData?.email === 'imported.counsellor@example.com'
    );
    const adminRow = importedRows.find(
      (row) => row.normalizedData?.email === 'imported.admin@example.com'
    );

    expect(counsellorRow.validationErrors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/password is required for non-tenant-admin imported users/i),
      ])
    );
    expect(adminRow.warnings).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/password setup invite will be issued/i),
      ])
    );
  });

  it('issues a secure tenant-admin setup invite when the imported admin omits a password', async () => {
    const preview = await createOnboardingBatchPreview({
      file: {
        originalname: 'secure-import.csv',
        buffer: Buffer.from(
          buildImportCsv({
            tenantAdminPassword: '',
            counsellorPassword: 'CounsellorPassword123!',
          })
        ),
      },
      actorUserId: actorUser._id,
    });

    expect(preview.validation.errorRows).toBe(0);

    const result = await commitOnboardingBatch({
      batchId: preview.batch._id,
      actor: actorUser,
      requestContext: {},
    });

    expect(result.onboarding).toMatchObject({
      loginEmail: 'imported.admin@example.com',
      credentialStrategy: 'password_setup_link',
    });
    expect(result.adminInvite).toMatchObject({
      state: 'pending',
      email: 'imported.admin@example.com',
    });

    const importedCompany = await Company.findById(result.tenant._id).lean();
    expect(importedCompany.metadata?.adminOnboarding).toMatchObject({
      loginEmail: 'imported.admin@example.com',
      credentialStrategy: 'password_setup_link',
      sendStatus: 'sent',
    });

    const importedAdmin = await User.findOne({
      companyId: result.tenant._id,
      email: 'imported.admin@example.com',
    })
      .select('+password')
      .lean();

    expect(importedAdmin).toBeTruthy();
    expect(importedAdmin.password).toBeTruthy();
    expect(importedAdmin.password).not.toBe('');
    expect(importedAdmin.password).not.toBe('ChangeMe123!');
  });
});

describe('Super admin bootstrap defaults', () => {
  it('keeps startup bootstrap disabled unless explicitly enabled', () => {
    expect(
      shouldBootstrapSuperAdminOnStartup({
        SUPERADMIN_EMAIL: 'owner@example.com',
      })
    ).toBe(false);

    expect(
      shouldBootstrapSuperAdminOnStartup({
        SUPERADMIN_EMAIL: 'owner@example.com',
        SUPERADMIN_BOOTSTRAP_ON_STARTUP: 'true',
      })
    ).toBe(true);
  });
});

// ─── Regression coverage for the role-workflow audit fixes ────────────────────
// These tests pin down the BLOCKER fixes from QA_ROLE_WORKFLOW_AUDIT.md so that a
// future refactor can't silently reintroduce them. They run as pure unit tests
// against the modified code without spinning up MongoDB.

describe('Role workflow audit — BLOCKER regressions', () => {
  it('protect rejects portal-typed JWTs (B12)', () => {
    const jwt = require('jsonwebtoken');
    const sendErrorMock = jest.fn();
    const portalToken = jwt.sign(
      {
        portal: true,
        subjectType: 'agent',
        subjectId: 'agent-id',
        companyId: 'company-id',
      },
      process.env.JWT_SECRET,
      { expiresIn: '5m' }
    );

    jest.isolateModules(() => {
      jest.doMock('../utils/responseHandler', () => ({ sendError: sendErrorMock }));
      jest.doMock('../src/modules/auth/auth.cookie', () => ({
        getAuthTokenFromRequest: () => portalToken,
      }));
      jest.doMock('../models/User', () => ({ findById: jest.fn() }));
      jest.doMock('../services/accessControl.service', () => ({
        buildEffectiveAccess: jest.fn(),
        hasPermission: jest.fn(),
      }));
      jest.doMock('../services/tenantProvisioning.service', () => ({
        ensureCompanySaaSSetup: jest.fn(),
      }));
      jest.doMock('../services/subscription.service', () => ({
        getEffectiveSubscription: jest.fn(),
        hasFeatureAccess: jest.fn(),
        isSubscriptionActive: jest.fn().mockReturnValue(true),
        isWithinLimit: jest.fn().mockReturnValue(true),
      }));
      jest.doMock('../utils/workspaceRoles', () => ({
        isPlatformOwnerRole: jest.fn().mockReturnValue(false),
        isPlatformWorkspaceRole: jest.fn().mockReturnValue(false),
      }));

      const { protect } = require('../middleware/AuthMiddleware');
      const next = jest.fn();
      return protect({ originalUrl: '/api/leads', url: '/api/leads' }, {}, next).then(() => {
        expect(next).not.toHaveBeenCalled();
        expect(sendErrorMock).toHaveBeenCalledWith(
          expect.anything(),
          401,
          'Portal tokens are not valid for staff routes'
        );
      });
    });
  });

  it('restrict() does not auto-bypass head_office_admin (B1)', () => {
    const sendErrorMock = jest.fn();
    jest.isolateModules(() => {
      jest.doMock('../utils/responseHandler', () => ({ sendError: sendErrorMock }));
      jest.doMock('../src/modules/auth/auth.cookie', () => ({
        getAuthTokenFromRequest: () => null,
      }));
      jest.doMock('../models/User', () => ({ findById: jest.fn() }));
      jest.doMock('../services/accessControl.service', () => ({
        buildEffectiveAccess: jest.fn(),
        hasPermission: jest.fn(),
      }));
      jest.doMock('../services/tenantProvisioning.service', () => ({
        ensureCompanySaaSSetup: jest.fn(),
      }));
      jest.doMock('../services/subscription.service', () => ({
        getEffectiveSubscription: jest.fn(),
        hasFeatureAccess: jest.fn(),
        isSubscriptionActive: jest.fn(),
        isWithinLimit: jest.fn(),
      }));
      jest.doMock('../utils/workspaceRoles', () => ({
        isPlatformOwnerRole: jest.fn(),
        isPlatformWorkspaceRole: jest.fn().mockReturnValue(false),
      }));

      const { restrict } = require('../middleware/AuthMiddleware');
      const middleware = restrict('manager');
      const next = jest.fn();
      const req = {
        user: { primaryRoleKey: 'head_office_admin', role: 'head_office_admin' },
      };
      middleware(req, {}, next);
      expect(next).not.toHaveBeenCalled();
      expect(sendErrorMock).toHaveBeenCalledWith(
        expect.anything(),
        403,
        'Forbidden: insufficient role'
      );
    });
  });

  it('OfficeVisit schema requires companyId (B7)', () => {
    const OfficeVisit = require('../models/OfficeVisit');
    const path = OfficeVisit.schema.path('companyId');
    expect(path).toBeTruthy();
    expect(path.isRequired).toBe(true);
  });

  it('Invoice payment subdoc supports idempotencyKey (B9)', () => {
    const Invoice = require('../models/Invoice');
    const paymentsArrayPath = Invoice.schema.path('payments');
    const subdocSchema = paymentsArrayPath?.schema || paymentsArrayPath?.caster?.schema;
    expect(subdocSchema).toBeTruthy();
    expect(subdocSchema.path('idempotencyKey')).toBeTruthy();
  });

  it('Commission schema supports auto-reverse fields (B11)', () => {
    const Commission = require('../models/Commission');
    expect(Commission.schema.path('cancelledAt')).toBeTruthy();
    expect(Commission.schema.path('cancelReason')).toBeTruthy();
    expect(Commission.schema.path('applicantId')).toBeTruthy();
  });

  it('isPlatformRole consults the workspaceRoles single source of truth (H-PLT-2)', () => {
    jest.isolateModules(() => {
      // Earlier sibling tests use jest.doMock to replace shared modules — unmock + isolate
      // here so we exercise the real accessControl.service implementation.
      jest.dontMock('../services/accessControl.service');
      jest.dontMock('../utils/workspaceRoles');
      const { isPlatformRole } = require('../services/accessControl.service');
      const { isPlatformWorkspaceRole } = require('../utils/workspaceRoles');
      expect(typeof isPlatformRole).toBe('function');
      expect(isPlatformRole('super_admin')).toBe(true);
      expect(isPlatformRole('super_admin_manager')).toBe(true);
      expect(isPlatformRole('head_office_admin')).toBe(false);
      expect(isPlatformWorkspaceRole('super_admin')).toBe(true);
      expect(isPlatformWorkspaceRole('admin')).toBe(false);
    });
  });
});
