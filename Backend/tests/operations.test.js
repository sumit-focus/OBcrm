const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
process.env.FOLLOWUP_REMINDER_ENABLED = 'false';

const { createApp } = require('../src/app/createApp');
const Company = require('../models/Company');
const Subscription = require('../models/Subscription');
const User = require('../models/User');
const Agent = require('../models/Agent');
const Student = require('../models/Student');
const Applicant = require('../models/Applicant');
const Commission = require('../models/Commission');
const University = require('../models/University');
const Course = require('../models/Course');

jest.setTimeout(120000);

let mongoServer;
let app;
let adminToken;
let adminTwoToken;
let managerToken;
let counselorToken;
let companyId;
let otherCompanyId;
let branchId;
let managerUserId;
let counselorUserId;
let agentId;
let studentId;
let applicantId;
let createdTaskId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const registerCompany = async (payload) =>
  request(app).post('/api/auth/register/company').send(payload);

const login = async (email, password) =>
  request(app).post('/api/auth/login').send({ email, password });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  const companyOne = await registerCompany({
    companyName: 'Operations Tenant',
    email: 'ops-admin@example.com',
    password: 'Password123!',
    name: 'Operations Admin',
    country: 'Nepal',
  });

  adminToken = companyOne.body.data.token;
  companyId = String(companyOne.body.data.user.companyId);

  await Company.findByIdAndUpdate(companyId, {
    'subscription.plan': 'enterprise',
    'subscription.status': 'active',
    'limits.maxUsers': 25,
  });
  await Subscription.findOneAndUpdate(
    { companyId },
    { $set: { plan: 'enterprise', status: 'active', userLimit: 25 } }
  );

  const branches = await request(app).get('/api/branches').set(auth(adminToken));
  branchId = String(branches.body.data[0]._id);

  const userFixtures = [
    ['Branch Manager', 'ops-manager@example.com', 'branch_manager'],
    ['Counselor', 'ops-counselor@example.com', 'counselor'],
  ];

  for (const [name, email, role] of userFixtures) {
    const response = await request(app)
      .post('/api/auth/register')
      .set(auth(adminToken))
      .send({
        name,
        email,
        password: 'Password123!',
        role,
        branchId,
      });

    expect(response.statusCode).toBe(201);
    if (role === 'branch_manager') {
      managerUserId = String(response.body.data.user._id || response.body.data.user.id);
    }
    if (role === 'counselor') {
      counselorUserId = String(response.body.data.user._id || response.body.data.user.id);
    }
  }

  managerToken = (await login('ops-manager@example.com', 'Password123!')).body.data.token;
  counselorToken = (await login('ops-counselor@example.com', 'Password123!')).body.data.token;

  const companyTwo = await registerCompany({
    companyName: 'Isolation Tenant',
    email: 'isolation-admin@example.com',
    password: 'Password123!',
    name: 'Isolation Admin',
    country: 'Nepal',
  });
  adminTwoToken = companyTwo.body.data.token;
  otherCompanyId = String(companyTwo.body.data.user.companyId);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Task, Attendance, And Leave Safety', () => {
  it('blocks task assignment to staff on approved leave or absent attendance and keeps available assignments working', async () => {
    const leaveCreate = await request(app)
      .post('/api/leaves')
      .set(auth(counselorToken))
      .send({
        startDate: new Date().toISOString(),
        endDate: new Date().toISOString(),
        reason: 'Medical leave',
      });

    expect(leaveCreate.statusCode).toBe(201);

    const leaveApprove = await request(app)
      .patch(`/api/leaves/${leaveCreate.body.data._id}/review`)
      .set(auth(managerToken))
      .send({ status: 'approved', decisionNote: 'Approved by branch manager' });

    expect(leaveApprove.statusCode).toBe(200);
    expect(leaveApprove.body.data.status).toBe('approved');

    const blockedTask = await request(app)
      .post('/api/tasks')
      .set(auth(adminToken))
      .send({
        title: 'Call the lead on leave',
        description: 'This should not assign due to approved leave.',
        assignedTo: counselorUserId,
        dueDate: new Date().toISOString(),
      });

    expect(blockedTask.statusCode).toBe(409);

    const markAbsent = await request(app)
      .post('/api/attendance/mark')
      .set(auth(managerToken))
      .send({
        userId: counselorUserId,
        date: new Date().toISOString(),
        status: 'absent',
        notes: 'Still unavailable',
      });

    expect(markAbsent.statusCode).toBe(200);

    const allowedTask = await request(app)
      .post('/api/tasks')
      .set(auth(adminToken))
      .send({
        title: 'Collect missing documents',
        description: 'Assigned to available branch manager.',
        assignedTo: managerUserId,
        dueDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        priority: 'high',
      });

    expect(allowedTask.statusCode).toBe(201);
    createdTaskId = String(allowedTask.body.data._id);

    const taskList = await request(app).get('/api/tasks').set(auth(managerToken));
    expect(taskList.statusCode).toBe(200);
    expect(taskList.body.data.tasks.some((task) => String(task._id) === createdTaskId)).toBe(true);

    const taskUpdate = await request(app)
      .patch(`/api/tasks/${createdTaskId}`)
      .set(auth(managerToken))
      .send({ status: 'completed', note: 'Documents collected' });

    expect(taskUpdate.statusCode).toBe(200);
    expect(taskUpdate.body.data.status).toBe('completed');
  });
});

describe('Portal, Chatbot, And Workflow Import Flow', () => {
  it('supports portal access, referral creation, tenant-aware chatbot responses, and spreadsheet workflow updates', async () => {
    const agentCreate = await request(app)
      .post('/api/agents')
      .set(auth(adminToken))
      .send({
        name: 'Referral Partner',
        email: 'agent@example.com',
        phone: '9801111111',
        branchId,
        commissionRate: 12,
      });

    expect(agentCreate.statusCode).toBe(201);
    agentId = String(agentCreate.body.data._id);

    const studentCreate = await request(app)
      .post('/api/students')
      .set(auth(adminToken))
      .send({
        fullName: 'Portal Student',
        email: 'portal-student@example.com',
        phone: '9802222222',
        branchId,
        agentId,
        interestedCourse: 'MBA',
        interestedCountries: ['Canada'],
      });

    expect(studentCreate.statusCode).toBe(201);
    studentId = String(studentCreate.body.data._id);

    const applicantCreate = await request(app)
      .post('/api/applicants')
      .set(auth(adminToken))
      .send({
        studentId,
        universityName: 'Maple University',
        country: 'Canada',
        courseName: 'MBA',
        intakeMonth: 'September',
        intakeYear: 2026,
      });

    expect(applicantCreate.statusCode).toBe(201);
    applicantId = String(applicantCreate.body.data._id);

    await Commission.create({
      companyId,
      branchId,
      agentId,
      studentId,
      amount: 500,
      commissionType: 'conversion',
      status: 'approved',
    });

    await University.create({
      companyId,
      name: 'Maple University',
      country: 'Canada',
      city: 'Toronto',
      isActive: true,
    });

    const universityTwo = await University.create({
      companyId: otherCompanyId,
      name: 'Leak Test University',
      country: 'Australia',
      city: 'Sydney',
      isActive: true,
    });

    const universityOne = await University.findOne({ companyId, name: 'Maple University' }).lean();
    await Course.create({
      companyId,
      universityId: universityOne._id,
      name: 'MBA',
      discipline: 'Business',
      level: 'Masters',
      country: 'Canada',
      feeAmount: 20000,
      englishRequirement: 'IELTS 6.5',
      isActive: true,
    });
    await Course.create({
      companyId: otherCompanyId,
      universityId: universityTwo._id,
      name: 'Cross Tenant Course',
      discipline: 'Engineering',
      level: 'Masters',
      country: 'Australia',
      feeAmount: 30000,
      englishRequirement: 'IELTS 6.5',
      isActive: true,
    });

    const studentAccess = await request(app)
      .post(`/api/portal/students/${studentId}/access`)
      .set(auth(adminToken))
      .send({
        email: 'portal-student@example.com',
        password: 'PortalPass123!',
      });

    expect(studentAccess.statusCode).toBe(200);

    const agentAccess = await request(app)
      .post(`/api/portal/agents/${agentId}/access`)
      .set(auth(adminToken))
      .send({
        email: 'agent@example.com',
        password: 'PortalPass123!',
      });

    expect(agentAccess.statusCode).toBe(200);

    const studentLogin = await request(app).post('/api/portal/student/login').send({
      email: 'portal-student@example.com',
      password: 'PortalPass123!',
      companyId,
    });
    expect(studentLogin.statusCode).toBe(200);

    const studentMe = await request(app)
      .get('/api/portal/student/me')
      .set(auth(studentLogin.body.data.token));
    expect(studentMe.statusCode).toBe(200);
    expect(String(studentMe.body.data.student._id)).toBe(studentId);

    const agentLogin = await request(app).post('/api/portal/agent/login').send({
      email: 'agent@example.com',
      password: 'PortalPass123!',
      companyId,
    });
    expect(agentLogin.statusCode).toBe(200);

    const agentMe = await request(app)
      .get('/api/portal/agent/me')
      .set(auth(agentLogin.body.data.token));
    expect(agentMe.statusCode).toBe(200);
    expect(agentMe.body.data.commissions).toHaveLength(1);

    const referralCreate = await request(app)
      .post('/api/portal/agent/leads')
      .set(auth(agentLogin.body.data.token))
      .send({
        name: 'Agent Referral Lead',
        phone: '9803333333',
        preferredCountries: ['Canada'],
        interestedCourse: 'MBA',
      });

    expect(referralCreate.statusCode).toBe(201);

    const chatbotResponse = await request(app)
      .post('/api/public/chatbot/query')
      .send({
        companyId,
        message: 'I want to study MBA in Canada',
        leadProfile: {
          preferredCountries: ['Canada'],
          interestedCourse: 'MBA',
          budget: 25000,
          ielts: 6.5,
        },
      });

    expect(chatbotResponse.statusCode).toBe(200);
    expect(chatbotResponse.body.data.recommendations[0].courseName).toBe('MBA');
    expect(chatbotResponse.body.data.recommendations.some((item) => item.courseName === 'Cross Tenant Course')).toBe(false);

    const csvBuffer = Buffer.from(
      'email,status,remarks,accountStatus\nportal-student@example.com,offer_received,Imported update,paid\n'
    );

    const importPreview = await request(app)
      .post('/api/workflow/import')
      .set(auth(adminToken))
      .field('apply', 'false')
      .attach('file', csvBuffer, 'workflow.csv');

    expect(importPreview.statusCode).toBe(200);
    expect(importPreview.body.data.totalRows).toBe(1);
    expect(importPreview.body.data.results[0].errors).toHaveLength(0);

    const importApply = await request(app)
      .post('/api/workflow/import')
      .set(auth(adminToken))
      .field('apply', 'true')
      .attach('file', csvBuffer, 'workflow.csv');

    expect(importApply.statusCode).toBe(200);
    expect(importApply.body.data.appliedCount).toBe(1);

    const updatedApplicant = await Applicant.findById(applicantId).lean();
    expect(updatedApplicant.status).toBe('offer_received');
    expect(updatedApplicant.applicationFee.status).toBe('paid');
    expect(updatedApplicant.notes.some((note) => note.content === 'Imported update')).toBe(true);
  });
});

describe('Tenant Chat Isolation', () => {
  it('keeps chat conversations private to the tenant and blocks cross-tenant access', async () => {
    const conversationResponse = await request(app)
      .post('/api/chat/conversations')
      .set(auth(adminToken))
      .send({ participantId: managerUserId });

    expect(conversationResponse.statusCode).toBe(200);
    const conversationId = String(conversationResponse.body.data.conversation.id);

    const messageResponse = await request(app)
      .post('/api/chat/messages')
      .set(auth(adminToken))
      .send({
        conversationId,
        text: 'Tenant-only operational note',
      });

    expect(messageResponse.statusCode).toBe(201);

    const sameTenantMessages = await request(app)
      .get(`/api/chat/conversations/${conversationId}/messages`)
      .set(auth(managerToken));

    expect(sameTenantMessages.statusCode).toBe(200);
    expect(sameTenantMessages.body.data.messages).toHaveLength(1);

    const crossTenantMessages = await request(app)
      .get(`/api/chat/conversations/${conversationId}/messages`)
      .set(auth(adminTwoToken));

    expect([403, 404]).toContain(crossTenantMessages.statusCode);
  });
});
