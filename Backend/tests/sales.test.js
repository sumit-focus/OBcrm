const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
process.env.FOLLOWUP_REMINDER_ENABLED = 'false';

const { createApp } = require('../src/app/createApp');
const User = require('../models/User');
const SalesTask = require('../models/SalesTask');
const SalesAccount = require('../models/SalesAccount');

jest.setTimeout(120000);

let mongoServer;
let app;
let ownerToken;
let companyId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const registerCompany = async (payload) =>
  request(app).post('/api/auth/register/company').send(payload);

const login = async (email, password) =>
  request(app).post('/api/auth/login').send({ email, password });

const buildFutureWorkingDate = () => {
  const date = new Date();
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = new Date(date);
    candidate.setDate(date.getDate() + offset);
    candidate.setHours(10, 0, 0, 0);
    if (candidate.getDay() >= 1 && candidate.getDay() <= 5) {
      return candidate;
    }
  }
  return new Date(Date.now() + 48 * 60 * 60 * 1000);
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  const companyResponse = await registerCompany({
    companyName: 'Control Plane',
    email: 'control@example.com',
    password: 'Password123!',
    name: 'Control Admin',
    country: 'Nepal',
  });
  companyId = String(companyResponse.body.data.user.companyId);

  await User.create({
    companyId,
    name: 'Platform Owner',
    email: 'owner.sales@example.com',
    password: 'Password123!',
    role: 'super_admin',
    primaryRoleKey: 'super_admin',
    isHeadOffice: true,
    managerEnabled: true,
    isActive: true,
  });

  ownerToken = (await login('owner.sales@example.com', 'Password123!')).body.data.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Platform Sales CRM Flow', () => {
  it('creates platform sales roles, keeps follow-ups looping, and hands won deals into tenant onboarding', async () => {
    const salesRepResponse = await request(app)
      .post('/api/super-admin/team')
      .set(auth(ownerToken))
      .send({
        name: 'Sales Rep',
        email: 'sales.rep@example.com',
        password: 'Password123!',
        role: 'sales_rep',
      });

    expect(salesRepResponse.statusCode).toBe(201);
    expect(salesRepResponse.body.data.user.role).toBe('super_admin_manager');
    expect(salesRepResponse.body.data.user.primaryRoleKey).toBe('sales_rep');

    const onboardingManagerResponse = await request(app)
      .post('/api/super-admin/team')
      .set(auth(ownerToken))
      .send({
        name: 'Onboarding Manager',
        email: 'onboarding.manager@example.com',
        password: 'Password123!',
        role: 'onboarding_manager',
      });

    const accountManagerResponse = await request(app)
      .post('/api/super-admin/team')
      .set(auth(ownerToken))
      .send({
        name: 'Account Manager',
        email: 'account.manager@example.com',
        password: 'Password123!',
        role: 'account_manager',
      });

    expect(onboardingManagerResponse.statusCode).toBe(201);
    expect(accountManagerResponse.statusCode).toBe(201);

    const salesLeadResponse = await request(app)
      .post('/api/super-admin/sales/leads')
      .set(auth(ownerToken))
      .send({
        companyName: 'Sunrise Consultancy',
        contactPerson: 'Nina Sharma',
        email: 'nina@sunriseconsultancy.com',
        phone: '9800001111',
        country: 'Nepal',
        city: 'Kathmandu',
        consultancyType: 'education_consultancy',
        teamSize: 12,
        branchCount: 3,
        source: 'website',
        desiredPlan: 'growth',
        estimatedDealValue: 4800,
        assignedTo: salesRepResponse.body.data.user.id,
        notes: 'Inbound request for a multi-branch rollout.',
      });

    expect(salesLeadResponse.statusCode).toBe(201);
    const salesLeadId = String(salesLeadResponse.body.data.lead.id);

    const initialTask = await SalesTask.findOne({
      companyId,
      salesLeadId,
      type: 'followup',
    }).sort({ createdAt: -1 });
    expect(initialTask).toBeTruthy();

    const nextFollowup = buildFutureWorkingDate();
    const completeTaskResponse = await request(app)
      .post(`/api/super-admin/sales/tasks/${initialTask._id}/complete`)
      .set(auth(ownerToken))
      .send({
        completionNote: 'Discovery call finished with positive qualification signals.',
        outcome: 'completed',
        nextFollowupDate: nextFollowup.toISOString().slice(0, 10),
        nextFollowupTime: '10:00',
      });

    expect(completeTaskResponse.statusCode).toBe(200);

    const leadDetailAfterFollowup = await request(app)
      .get(`/api/super-admin/sales/leads/${salesLeadId}`)
      .set(auth(ownerToken));

    expect(leadDetailAfterFollowup.statusCode).toBe(200);
    expect(
      leadDetailAfterFollowup.body.data.tasks.filter(
        (task) => task.type === 'followup' && task.status !== 'completed'
      ).length
    ).toBeGreaterThan(0);
    expect(leadDetailAfterFollowup.body.data.lead.nextFollowupAt).toBeTruthy();

    const proposalResponse = await request(app)
      .post(`/api/super-admin/sales/leads/${salesLeadId}/proposals`)
      .set(auth(ownerToken))
      .send({
        planKey: 'growth',
        planName: 'Growth',
        subtotal: 4500,
        onboardingFee: 300,
        setupFee: 0,
        modules: ['crm', 'billing', 'onboarding'],
        status: 'sent',
        notes: 'Formal proposal sent after qualification and follow-up.',
      });

    expect(proposalResponse.statusCode).toBe(201);
    const proposalId = String(proposalResponse.body.data.proposal._id);

    const acceptProposalResponse = await request(app)
      .patch(`/api/super-admin/sales/proposals/${proposalId}`)
      .set(auth(ownerToken))
      .send({
        status: 'accepted',
        accountManagerId: accountManagerResponse.body.data.user.id,
        onboardingManagerId: onboardingManagerResponse.body.data.user.id,
      });

    expect(acceptProposalResponse.statusCode).toBe(200);

    const account = await SalesAccount.findOne({
      companyId,
      salesLeadId,
    }).lean();
    expect(account).toBeTruthy();
    expect(account.plan).toBe('growth');

    const createTenantResponse = await request(app)
      .post('/api/super-admin/tenants')
      .set(auth(ownerToken))
      .send({
        salesAccountId: String(account._id),
        consultancy: {
          name: 'Sunrise Consultancy',
          email: 'ops@sunrise-consultancy.com',
          country: 'Nepal',
          timezone: 'Asia/Kathmandu',
          currency: 'USD',
        },
        adminUser: {
          name: 'Nina Sharma',
          email: 'admin@sunrise-consultancy.com',
          password: 'Password123!',
          phone: '9800001111',
        },
        plan: {
          key: 'growth',
          status: 'active',
          billingCycle: 'monthly',
        },
        branding: {
          supportEmail: 'support@sunrise-consultancy.com',
        },
        branches: [
          {
            name: 'Kathmandu HQ',
            code: 'HQ',
            city: 'Kathmandu',
            country: 'Nepal',
            visibility: 'tenant',
          },
        ],
      });

    expect(createTenantResponse.statusCode).toBe(201);
    expect(createTenantResponse.body.data.tenant.id).toBeTruthy();

    const linkedAccount = await SalesAccount.findById(account._id).lean();
    expect(String(linkedAccount.tenantId)).toBe(String(createTenantResponse.body.data.tenant.id));
    expect(linkedAccount.onboardingStatus).toBe('tenant_created');
  });
});
