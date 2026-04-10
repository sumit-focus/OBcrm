const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
process.env.FOLLOWUP_REMINDER_ENABLED = 'false';

const { createApp } = require('../src/app/createApp');
const Company = require('../models/Company');
const Lead = require('../models/Lead');
const Student = require('../models/Student');
const Applicant = require('../models/Applicant');
const Course = require('../models/Course');
const University = require('../models/University');
const Notification = require('../models/Notification');
const StudentAcademicProfile = require('../models/StudentAcademicProfile');
const StudentTestScore = require('../models/StudentTestScore');
const CareerInterestProfile = require('../models/CareerInterestProfile');
const CourseRecommendation = require('../models/CourseRecommendation');
const Subscription = require('../models/Subscription');
const TenantBillingInvoice = require('../models/TenantBillingInvoice');
const User = require('../models/User');
const DashboardConfig = require('../models/DashboardConfig');

jest.setTimeout(120000);

let mongoServer;
let app;
let adminToken;
let adminTwoToken;
let superAdminToken;
let managerToken;
let counselorToken;
let frontdeskToken;
let accountantToken;
let applicationOfficerToken;
let companyId;
let otherCompanyId;
let headOfficeBranchId;
let branchTwoId;
let counselorUserId;
let leadBranchOneId;
let leadBranchTwoId;
let studentId;
let applicantId;
let completedFollowUpId;
let nextPendingFollowUpId;

const registerCompany = async (payload) =>
  request(app).post('/api/auth/register/company').send(payload);

const login = async (email, password) =>
  request(app).post('/api/auth/login').send({ email, password });

const auth = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  const companyOne = await registerCompany({
    companyName: 'Tenant One',
    email: 'admin1@example.com',
    password: 'Password123!',
    name: 'Tenant One Admin',
    country: 'Nepal',
  });
  adminToken = companyOne.body.data.token;
  companyId = String(companyOne.body.data.user.companyId);
  await Company.findByIdAndUpdate(companyId, {
    'subscription.plan': 'enterprise',
    'subscription.status': 'active',
    'limits.maxUsers': 20,
  });
  await Subscription.findOneAndUpdate(
    { companyId },
    { $set: { plan: 'enterprise', status: 'active', userLimit: 20 } }
  );

  const branches = await request(app)
    .get('/api/branches')
    .set(auth(adminToken));
  headOfficeBranchId = String(branches.body.data[0]._id);

  await User.create({
    companyId,
    branchId: headOfficeBranchId,
    name: 'Platform Owner',
    email: 'owner@example.com',
    password: 'Password123!',
    role: 'super_admin',
    primaryRoleKey: 'super_admin',
    isHeadOffice: true,
    managerEnabled: true,
    isActive: true,
  });
  superAdminToken = (await login('owner@example.com', 'Password123!')).body.data.token;

  const branchTwo = await request(app)
    .post('/api/branches')
    .set(auth(adminToken))
    .send({ name: 'Pokhara Branch', city: 'Pokhara', country: 'Nepal' });
  branchTwoId = String(branchTwo.body.data._id);

  const userFixtures = [
    ['Manager', 'manager@example.com', 'manager', headOfficeBranchId],
    ['Counselor', 'counselor@example.com', 'counselor', headOfficeBranchId],
    ['Frontdesk', 'frontdesk@example.com', 'frontdesk', headOfficeBranchId],
    ['Accountant', 'accountant@example.com', 'accountant', headOfficeBranchId],
    ['Application Officer', 'appoff@example.com', 'application_officer', headOfficeBranchId],
  ];

  for (const [name, email, role, branchId] of userFixtures) {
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
    if (role === 'counselor') {
      counselorUserId = String(response.body.data.user._id || response.body.data.user.id);
    }
  }

  managerToken = (await login('manager@example.com', 'Password123!')).body.data.token;
  counselorToken = (await login('counselor@example.com', 'Password123!')).body.data.token;
  frontdeskToken = (await login('frontdesk@example.com', 'Password123!')).body.data.token;
  accountantToken = (await login('accountant@example.com', 'Password123!')).body.data.token;
  applicationOfficerToken = (await login('appoff@example.com', 'Password123!')).body.data.token;

  const companyTwo = await registerCompany({
    companyName: 'Tenant Two',
    email: 'admin2@example.com',
    password: 'Password123!',
    name: 'Tenant Two Admin',
    country: 'Nepal',
  });
  adminTwoToken = companyTwo.body.data.token;
  otherCompanyId = String(companyTwo.body.data.user.companyId);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Auth Session Flow', () => {
  it('issues an HttpOnly session cookie, supports cookie-backed auth, and clears it on logout', async () => {
    const agent = request.agent(app);

    const loginResponse = await agent.post('/api/auth/login').send({
      email: 'admin1@example.com',
      password: 'Password123!',
    });

    expect(loginResponse.statusCode).toBe(200);
    expect(loginResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/token=/)])
    );
    expect(loginResponse.headers['set-cookie'].some((cookie) => /HttpOnly/i.test(cookie))).toBe(true);

    const meResponse = await agent.get('/api/auth/me');
    expect(meResponse.statusCode).toBe(200);
    expect(String(meResponse.body.data.companyId)).toBe(companyId);

    const logoutResponse = await agent.post('/api/auth/logout');
    expect(logoutResponse.statusCode).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.statusCode).toBe(401);
  });
});

describe('Platform Workspace Access Flow', () => {
  it('restores the superadmin into the platform workspace and blocks tenant routes until impersonation', async () => {
    const superAdminProfile = await request(app)
      .get('/api/auth/me')
      .set(auth(superAdminToken));

    expect(superAdminProfile.statusCode).toBe(200);
    expect(superAdminProfile.body.data.primaryRoleKey).toBe('super_admin');
    expect(superAdminProfile.body.data.workspaceZone).toBe('platform');

    const platformOverview = await request(app)
      .get('/api/super-admin/overview')
      .set(auth(superAdminToken));

    expect(platformOverview.statusCode).toBe(200);
    expect(platformOverview.body.data.kpis.totalTenants).toBeGreaterThanOrEqual(2);

    const tenantRouteAttempt = await request(app)
      .get('/api/leads')
      .set(auth(superAdminToken));

    expect(tenantRouteAttempt.statusCode).toBe(403);
    expect(tenantRouteAttempt.body.message).toMatch(/Platform users can only access platform routes directly/i);
  });

  it('keeps tenant users inside the tenant workspace and blocks platform control routes', async () => {
    const tenantProfile = await request(app)
      .get('/api/auth/me')
      .set(auth(adminToken));

    expect(tenantProfile.statusCode).toBe(200);
    expect(tenantProfile.body.data.primaryRoleKey).toBe('head_office_admin');
    expect(tenantProfile.body.data.workspaceZone).toBe('tenant');

    const platformRouteAttempt = await request(app)
      .get('/api/super-admin/overview')
      .set(auth(adminToken));

    expect(platformRouteAttempt.statusCode).toBe(403);
    expect(platformRouteAttempt.body.message).toMatch(/tenant users cannot access platform control routes/i);
  });
});

describe('Lead Core Flow', () => {
  it('creates, stores, fetches, updates, assigns, and isolates leads by tenant', async () => {
    const createResponse = await request(app)
      .post('/api/leads')
      .set(auth(adminToken))
      .send({
        name: 'Primary Lead',
        email: 'lead-one@example.com',
        mobile: '9800000000',
        interestedFor: 'Study Abroad',
        courseLevel: 'Bachelor',
        stream: 'Science',
        branchId: headOfficeBranchId,
        assignedCounsellor: counselorUserId,
        preferredCountries: ['Australia'],
      });

    expect(createResponse.statusCode).toBe(201);
    leadBranchOneId = String(createResponse.body.data.lead._id);
    expect(createResponse.body.data.assignments).toHaveLength(1);

    const leadInDb = await Lead.findById(leadBranchOneId).lean();
    expect(String(leadInDb.companyId)).toBe(companyId);
    expect(leadInDb.status).toBe('new');
    expect(leadInDb.stage).toBe('new');
    expect(leadInDb.stageOrder).toBe(1);

    const listResponse = await request(app).get('/api/leads').set(auth(adminToken));
    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.body.data.leads.some((lead) => String(lead._id) === leadBranchOneId)).toBe(true);

    const detailResponse = await request(app)
      .get(`/api/leads/${leadBranchOneId}`)
      .set(auth(adminToken));
    expect(detailResponse.statusCode).toBe(200);
    expect(detailResponse.body.data.assignments).toHaveLength(1);

    const updateResponse = await request(app)
      .put(`/api/leads/${leadBranchOneId}`)
      .set(auth(adminToken))
      .send({
        name: 'Primary Lead Updated',
        stream: 'Management',
        branchId: headOfficeBranchId,
      });
    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.body.data.lead.stream).toBe('Management');

    const otherTenantList = await request(app).get('/api/leads').set(auth(adminTwoToken));
    expect(otherTenantList.statusCode).toBe(200);
    expect(otherTenantList.body.data.leads.some((lead) => String(lead._id) === leadBranchOneId)).toBe(false);

    const otherTenantDetail = await request(app)
      .get(`/api/leads/${leadBranchOneId}`)
      .set(auth(adminTwoToken));
    expect(otherTenantDetail.statusCode).toBe(404);
  });
});

describe('Workflow And Follow-up Flow', () => {
  it('moves stages, persists follow-ups, completes them, and queues the next step', async () => {
    const branchTwoLead = await request(app)
      .post('/api/leads')
      .set(auth(adminToken))
      .send({
        name: 'Second Branch Lead',
        email: 'lead-two@example.com',
        mobile: '9800000002',
        interestedFor: 'Masters',
        courseLevel: 'Masters',
        stream: 'Business',
        branchId: branchTwoId,
      });
    leadBranchTwoId = String(branchTwoLead.body.data.lead._id);

    const stageResponse = await request(app)
      .post(`/api/leads/${leadBranchOneId}/status`)
      .set(auth(adminToken))
      .send({ status: 'qualified' });
    expect(stageResponse.statusCode).toBe(200);
    expect(stageResponse.body.data.lead.status).toBe('qualified');
    expect(stageResponse.body.data.lead.stage).toBe('qualified');

    const followUpResponse = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followup`)
      .set(auth(adminToken))
      .send({
        scheduledAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        type: 'call',
        notes: 'Initial outreach',
      });
    expect(followUpResponse.statusCode).toBe(200);
    completedFollowUpId = String(followUpResponse.body.data.followUp._id);

    await request(app)
      .post(`/api/leads/${leadBranchTwoId}/followup`)
      .set(auth(adminToken))
      .send({
        scheduledAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        type: 'email',
        notes: 'Other branch follow-up',
      });

    const listBeforeComplete = await request(app)
      .get('/api/leads/followups')
      .set(auth(adminToken));
    expect(listBeforeComplete.statusCode).toBe(200);
    expect(listBeforeComplete.body.data.followUps.some((row) => row.status === 'overdue')).toBe(true);

    const completionResponse = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${completedFollowUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Spoke with the student',
        outcomeType: 'next_followup_needed',
        nextFollowUpDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        followUpMethod: 'call',
      });
    expect(completionResponse.statusCode).toBe(200);

    const updatedLead = await Lead.findById(leadBranchOneId).lean();
    expect(updatedLead.followUps[0].status).toBe('completed');
    expect(updatedLead.followUps[0].completionNotes).toBe('Spoke with the student');
    expect(updatedLead.followUps).toHaveLength(2);
    nextPendingFollowUpId = String(updatedLead.followUps[1]._id);

    const summaryResponse = await request(app)
      .get('/api/leads/followups/summary')
      .set(auth(adminToken));
    expect(summaryResponse.statusCode).toBe(200);
    expect(summaryResponse.body.data.counts.pending).toBeGreaterThanOrEqual(1);
    expect(summaryResponse.body.data.counts.completed).toBeGreaterThanOrEqual(1);

    const dueResponse = await request(app)
      .get('/api/leads/followups/due')
      .set(auth(adminToken));
    expect(dueResponse.statusCode).toBe(200);
    expect(dueResponse.body.data.overdue.some((row) => row.leadId === leadBranchTwoId)).toBe(true);
    expect(dueResponse.body.data.overdue.some((row) => row._id === completedFollowUpId)).toBe(false);

    const queueResponse = await request(app)
      .get('/api/leads/queues')
      .set(auth(adminToken));
    expect(queueResponse.statusCode).toBe(200);
    expect(
      queueResponse.body.data.queues.some(
        (queue) => queue.key === 'overdue_follow_ups' && queue.count >= 1
      )
    ).toBe(true);

    const overdueQueue = await request(app)
      .get('/api/leads')
      .query({ queue: 'overdue_follow_ups' })
      .set(auth(adminToken));
    expect(overdueQueue.statusCode).toBe(200);
    expect(overdueQueue.body.data.leads.some((lead) => String(lead._id) === leadBranchTwoId)).toBe(true);

    const actionLeadResponse = await request(app)
      .post('/api/leads')
      .set(auth(adminToken))
      .send({
        name: 'Action Enforcement Lead',
        email: 'lead-action@example.com',
        mobile: '9800000009',
        interestedFor: 'Masters',
        courseLevel: 'Masters',
        stream: 'IT',
        branchId: headOfficeBranchId,
        assignedCounsellor: counselorUserId,
      });
    expect(actionLeadResponse.statusCode).toBe(201);
    const actionLeadId = String(actionLeadResponse.body.data.lead._id);

    const actionFollowUpResponse = await request(app)
      .post(`/api/leads/${actionLeadId}/followup`)
      .set(auth(adminToken))
      .send({
        scheduledAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        type: 'call',
        notes: 'Need a final disposition',
      });
    expect(actionFollowUpResponse.statusCode).toBe(200);
    const actionFollowUpId = String(actionFollowUpResponse.body.data.followUp._id);

    const missingActionResponse = await request(app)
      .post(`/api/leads/${actionLeadId}/followups/${actionFollowUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Conversation finished without a next action',
        followUpMethod: 'call',
      });
    expect(missingActionResponse.statusCode).toBe(400);
    expect(missingActionResponse.body.message).toMatch(/requires one next action/i);

    const coldCompletionResponse = await request(app)
      .post(`/api/leads/${actionLeadId}/followups/${actionFollowUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Lead wants to pause for now',
        actionType: 'mark_cold',
        followUpMethod: 'call',
      });
    expect(coldCompletionResponse.statusCode).toBe(200);

    const coldLead = await Lead.findById(actionLeadId).lean();
    expect(coldLead.isColdLead).toBe(true);

    const coldQueueResponse = await request(app)
      .get('/api/leads')
      .query({ queue: 'cold_leads' })
      .set(auth(adminToken));
    expect(coldQueueResponse.statusCode).toBe(200);
    expect(
      coldQueueResponse.body.data.leads.some((lead) => String(lead._id) === actionLeadId)
    ).toBe(true);
  });
});

describe('Student, Applicant, Dashboard, And Role Flow', () => {
  it('creates students and applicants, syncs dashboard counts, and enforces role scope', async () => {
    const createStudent = await request(app)
      .post('/api/students')
      .set(auth(counselorToken))
      .send({
        fullName: 'Student One',
        firstName: 'Student',
        lastName: 'One',
        email: 'student-one@example.com',
        phone: '9811111111',
      });
    expect(createStudent.statusCode).toBe(201);
    studentId = String(createStudent.body.data._id);

    const studentList = await request(app)
      .get('/api/students')
      .set(auth(counselorToken));
    expect(studentList.statusCode).toBe(200);
    expect(studentList.body.data.students.some((student) => String(student._id) === studentId)).toBe(true);
    expect(await Student.findById(studentId)).toBeTruthy();

    const createApplicant = await request(app)
      .post('/api/applicants')
      .set(auth(applicationOfficerToken))
      .send({
        studentId,
        universityName: 'Global University',
        country: 'Australia',
        courseName: 'MBA',
        intakeMonth: 'September',
        intakeYear: 2026,
      });
    expect(createApplicant.statusCode).toBe(201);
    applicantId = String(createApplicant.body.data._id);

    const applicantStatus = await request(app)
      .patch(`/api/applicants/${applicantId}/status`)
      .set(auth(applicationOfficerToken))
      .send({ status: 'assessment' });
    expect(applicantStatus.statusCode).toBe(200);
    expect((await Applicant.findById(applicantId).lean()).status).toBe('assessment');

    const dashboardAdmin = await request(app)
      .get('/api/dashboard/stats')
      .set(auth(adminToken));
    expect(dashboardAdmin.statusCode).toBe(200);
    expect(dashboardAdmin.body.data.totalLeads).toBeGreaterThanOrEqual(2);
    expect(dashboardAdmin.body.data.totalStudents).toBeGreaterThanOrEqual(1);
    expect(dashboardAdmin.body.data.totalApplications).toBeGreaterThanOrEqual(1);
    expect(dashboardAdmin.body.data.applicationsByStatus.assessment).toBeGreaterThanOrEqual(1);
    expect(dashboardAdmin.body.data.slaSummary.overdueFollowUpCount).toBeGreaterThanOrEqual(1);

    const frontdeskLeadCreate = await request(app)
      .post('/api/leads')
      .set(auth(frontdeskToken))
      .send({
        name: 'Frontdesk Lead',
        email: 'frontdesk-lead@example.com',
        mobile: '9800000003',
        interestedFor: 'Diploma',
        courseLevel: 'Diploma',
        stream: 'IT',
        branchId: headOfficeBranchId,
      });
    expect(frontdeskLeadCreate.statusCode).toBe(201);

    const frontdeskCannotComplete = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${nextPendingFollowUpId}/complete`)
      .set(auth(frontdeskToken))
      .send({ notes: 'Should fail' });
    expect(frontdeskCannotComplete.statusCode).toBe(403);

    const accountantCannotCreateLead = await request(app)
      .post('/api/leads')
      .set(auth(accountantToken))
      .send({
        name: 'Blocked Lead',
        mobile: '9800000004',
        interestedFor: 'Test',
        courseLevel: 'Test',
        stream: 'Test',
        branchId: headOfficeBranchId,
      });
    expect(accountantCannotCreateLead.statusCode).toBe(403);

    const branchScopedLeads = await request(app)
      .get('/api/leads')
      .set(auth(frontdeskToken));
    expect(branchScopedLeads.statusCode).toBe(200);
    expect(branchScopedLeads.body.data.leads.some((lead) => String(lead._id) === leadBranchTwoId)).toBe(false);

    const branchScopedFollowUps = await request(app)
      .get('/api/leads/followups')
      .set(auth(frontdeskToken));
    expect(branchScopedFollowUps.statusCode).toBe(200);
    expect(branchScopedFollowUps.body.data.followUps.some((row) => row.leadId === leadBranchTwoId)).toBe(false);

    const managerDashboard = await request(app)
      .get('/api/dashboard/stats')
      .set(auth(managerToken));
    expect(managerDashboard.statusCode).toBe(200);
    expect(managerDashboard.body.data.totalLeads).toBeLessThanOrEqual(dashboardAdmin.body.data.totalLeads);

    expect(companyId).not.toBe(otherCompanyId);
  });
});

describe('Application Gating And Course AI Safety', () => {
  it('notifies application and finance teams, then blocks progression until the account is cleared', async () => {
    const applicationOfficer = await User.findOne({ email: 'appoff@example.com' }).lean();
    const accountant = await User.findOne({ email: 'accountant@example.com' }).lean();

    const gatedStudentResponse = await request(app)
      .post('/api/students')
      .set(auth(counselorToken))
      .send({
        fullName: 'Finance Gated Student',
        firstName: 'Finance',
        lastName: 'Gated',
        email: 'finance-gated@example.com',
        phone: '9822222222',
      });

    expect(gatedStudentResponse.statusCode).toBe(201);
    const gatedStudentId = String(gatedStudentResponse.body.data._id);

    const createApplicant = await request(app)
      .post('/api/applicants')
      .set(auth(applicationOfficerToken))
      .send({
        studentId: gatedStudentId,
        universityName: 'Finance Gate University',
        country: 'Australia',
        courseName: 'Master of Finance',
        intakeMonth: 'February',
        intakeYear: 2027,
        assignedOfficer: applicationOfficer._id,
      });

    expect(createApplicant.statusCode).toBe(201);
    const gatedApplicantId = String(createApplicant.body.data._id);
    expect(createApplicant.body.data.accountClearance.isCleared).toBe(false);

    const applicationNotifications = await Notification.find({
      companyId,
      entityId: gatedApplicantId,
      entityType: 'application',
    }).lean();

    expect(
      applicationNotifications.some((item) => String(item.user) === String(applicationOfficer._id))
    ).toBe(true);
    expect(
      applicationNotifications.some((item) => String(item.user) === String(accountant._id))
    ).toBe(true);

    const blockedProgress = await request(app)
      .patch(`/api/applicants/${gatedApplicantId}/status`)
      .set(auth(applicationOfficerToken))
      .send({ status: 'offer' });

    expect(blockedProgress.statusCode).toBe(400);
    expect(blockedProgress.body.message).toMatch(/Account clearance/i);

    const createInvoiceResponse = await request(app)
      .post('/api/invoices')
      .set(auth(accountantToken))
      .send({
        studentId: gatedStudentId,
        applicantId: gatedApplicantId,
        items: [{ description: 'Application clearance fee', amount: 125 }],
        subTotal: 125,
        taxPercentage: 0,
        totalAmount: 125,
        currency: 'USD',
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      });

    expect(createInvoiceResponse.statusCode).toBe(201);
    const invoiceId = String(createInvoiceResponse.body.data._id);

    const markPaidResponse = await request(app)
      .patch(`/api/invoices/${invoiceId}/status`)
      .set(auth(accountantToken))
      .send({ status: 'paid', paymentMethod: 'cash' });

    expect(markPaidResponse.statusCode).toBe(200);
    expect((await Applicant.findById(gatedApplicantId).lean()).applicationFee.status).toBe('paid');

    const allowedProgress = await request(app)
      .patch(`/api/applicants/${gatedApplicantId}/status`)
      .set(auth(applicationOfficerToken))
      .send({ status: 'offer', notes: 'Finance cleared the record' });

    expect(allowedProgress.statusCode).toBe(200);
    expect(allowedProgress.body.data.accountClearance.isCleared).toBe(true);
  });

  it('generates course AI recommendations only from the current tenant course catalog', async () => {
    const tenantUniversity = await University.create({
      companyId,
      name: 'Tenant One Technology University',
      country: 'Australia',
      city: 'Sydney',
      website: 'https://tenant-one.example.edu',
      isActive: true,
    });

    const otherTenantUniversity = await University.create({
      companyId: otherCompanyId,
      name: 'Tenant Two Technology University',
      country: 'Australia',
      city: 'Brisbane',
      website: 'https://tenant-two.example.edu',
      isActive: true,
    });

    const tenantCourse = await Course.create({
      companyId,
      universityId: tenantUniversity._id,
      name: 'Master of Applied Technology',
      level: 'Postgraduate',
      discipline: 'Technology',
      feeAmount: 24000,
      currency: 'AUD',
      country: 'Australia',
      campus: 'Sydney',
      englishRequirement: 'IELTS 6.5 overall',
      entryRequirements: {
        academic: '65%',
        gpa: '3.0',
        ielts: '6.5',
      },
      isActive: true,
    });

    await Course.create({
      companyId: otherCompanyId,
      universityId: otherTenantUniversity._id,
      name: 'Master of Cross Tenant Leakage',
      level: 'Postgraduate',
      discipline: 'Technology',
      feeAmount: 18000,
      currency: 'AUD',
      country: 'Australia',
      campus: 'Brisbane',
      englishRequirement: 'IELTS 6.0 overall',
      entryRequirements: {
        academic: '55%',
        gpa: '2.5',
        ielts: '6.0',
      },
      isActive: true,
    });

    await StudentAcademicProfile.create({
      leadId: leadBranchOneId,
      qualificationLevel: 'Bachelors',
      academicScore: 78,
      gradingType: 'Percentage',
      stream: 'Science',
      completionYear: 2024,
      studyGap: 0,
      backlogCount: 0,
      institutionName: 'Tenant College',
    });

    await StudentTestScore.create({
      leadId: leadBranchOneId,
      testType: 'IELTS',
      overallScore: 7,
      testDate: new Date(),
    });

    await CareerInterestProfile.create({
      leadId: leadBranchOneId,
      desiredLevel: 'Postgraduate',
      targetPrograms: ['Technology'],
      careerGoal: 'Study advanced technology programs',
      preferredCountries: ['Australia'],
      budgetRange: '25000',
    });

    const generateRecommendations = await request(app)
      .get(`/api/course-ai/${leadBranchOneId}/generate`)
      .query({ type: 'lead' })
      .set(auth(adminToken));

    expect(generateRecommendations.statusCode).toBe(200);
    expect(generateRecommendations.body.data).toHaveLength(1);
    expect(String(generateRecommendations.body.data[0].courseId._id)).toBe(String(tenantCourse._id));

    const storedRecommendations = await CourseRecommendation.find({
      companyId,
      leadId: leadBranchOneId,
    }).lean();

    expect(storedRecommendations).toHaveLength(1);
    expect(storedRecommendations[0].courseModel).toBe('Course');

    const crossTenantRead = await request(app)
      .get(`/api/course-ai/${leadBranchOneId}`)
      .query({ type: 'lead' })
      .set(auth(adminTwoToken));

    expect(crossTenantRead.statusCode).toBe(404);
  });
});

describe('Platform Billing And AI Setup Flow', () => {
  it('keeps tenant billing read-only and lets super admin generate onboarding setup recommendations', async () => {
    const tenantBillingUpdate = await request(app)
      .put('/api/organization/subscription')
      .set(auth(adminToken))
      .send({ plan: 'enterprise' });

    expect(tenantBillingUpdate.statusCode).toBe(403);

    const recommendationResponse = await request(app)
      .post('/api/super-admin/onboarding/recommendations')
      .set(auth(superAdminToken))
      .send({
        consultancy: {
          name: 'AI Ready Consultancy',
          email: 'ai-ready@example.com',
          country: 'Nepal',
        },
        onboardingProfile: {
          targetDestinationCountries: 'Australia, Canada',
          serviceOfferings: 'Study Abroad, Visa Support',
          businessModel: 'consultancy',
          teamSize: 12,
          workflowPreference: 'country_driven',
          followUpProcessStyle: 'balanced',
        },
        branches: [
          { name: 'Kathmandu HQ' },
          { name: 'Pokhara Branch' },
        ],
      });

    expect(recommendationResponse.statusCode).toBe(200);
    expect(recommendationResponse.body.data.recommendation.plan.key).toBeTruthy();
    expect(recommendationResponse.body.data.recommendation.dashboard.widgets.length).toBeGreaterThan(0);

    const tenantCreateResponse = await request(app)
      .post('/api/super-admin/tenants')
      .set(auth(superAdminToken))
      .send({
        consultancy: {
          name: 'AI Setup Tenant',
          email: 'ai-setup-tenant@example.com',
          country: 'Nepal',
          timezone: 'Asia/Kathmandu',
        },
        adminUser: {
          name: 'AI Tenant Admin',
          email: 'ai-tenant-admin@example.com',
          password: 'Password123!',
        },
        onboardingProfile: {
          targetDestinationCountries: 'Australia, Canada',
          serviceOfferings: 'Study Abroad, Visa Support',
          businessModel: 'consultancy',
          teamSize: 12,
          workflowPreference: 'country_driven',
          followUpProcessStyle: 'balanced',
        },
        branches: [
          { name: 'Kathmandu HQ', code: 'KTM' },
          { name: 'Pokhara Branch', code: 'PKR' },
        ],
        aiSetup: {
          applyRecommendations: true,
          recommendation: recommendationResponse.body.data.recommendation,
        },
      });

    expect(tenantCreateResponse.statusCode).toBe(201);
    const createdTenantId = String(tenantCreateResponse.body.data.tenant.id);
    expect(tenantCreateResponse.body.data.aiDashboardConfig).toBeTruthy();

    const createdSubscription = await Subscription.findOne({ companyId: createdTenantId }).lean();
    expect(createdSubscription.featureAccess.aiSetupAssistant).toBe(true);

    const createdDashboardConfig = await DashboardConfig.findOne({
      companyId: createdTenantId,
      scope: 'tenant',
      key: 'default_tenant_dashboard',
    }).lean();
    expect(createdDashboardConfig).toBeTruthy();
    expect((createdDashboardConfig.widgets || []).length).toBeGreaterThan(0);
  });

  it('only applies AI setup after approval and keeps the non-approved path inert', async () => {
    const recommendationResponse = await request(app)
      .post('/api/super-admin/onboarding/recommendations')
      .set(auth(superAdminToken))
      .send({
        consultancy: {
          name: 'Approval Check Consultancy',
          email: 'approval-check@example.com',
          country: 'Nepal',
        },
        onboardingProfile: {
          targetDestinationCountries: 'Australia',
          serviceOfferings: 'Study Abroad',
          businessModel: 'consultancy',
          teamSize: 6,
        },
      });

    expect(recommendationResponse.statusCode).toBe(200);

    const tenantCreateResponse = await request(app)
      .post('/api/super-admin/tenants')
      .set(auth(superAdminToken))
      .send({
        consultancy: {
          name: 'Approval Off Tenant',
          email: 'approval-off-tenant@example.com',
          country: 'Nepal',
          timezone: 'Asia/Kathmandu',
        },
        adminUser: {
          name: 'Approval Off Admin',
          email: 'approval-off-admin@example.com',
          password: 'Password123!',
        },
        aiSetup: {
          applyRecommendations: false,
          recommendation: recommendationResponse.body.data.recommendation,
        },
      });

    expect(tenantCreateResponse.statusCode).toBe(201);
    expect(tenantCreateResponse.body.data.aiDashboardConfig).toBeFalsy();

    const createdTenantId = String(tenantCreateResponse.body.data.tenant.id);
    const createdSubscription = await Subscription.findOne({ companyId: createdTenantId }).lean();
    expect(createdSubscription.featureAccess.aiSetupAssistant).not.toBe(true);
  });
});

describe('Owner Billing Invoice Flow', () => {
  it('lets the platform owner issue tenant invoices, update status, and exposes them read-only to the tenant', async () => {
    const createInvoiceResponse = await request(app)
      .post(`/api/super-admin/tenants/${companyId}/invoices`)
      .set(auth(superAdminToken))
      .send({
        amount: 249,
        currency: 'USD',
        status: 'pending',
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        billingPeriodLabel: 'April 2026',
        notes: 'Owner-issued monthly invoice',
      });

    expect(createInvoiceResponse.statusCode).toBe(201);
    const tenantInvoiceId = String(createInvoiceResponse.body.data.invoice._id);
    const tenantInvoiceNumber = createInvoiceResponse.body.data.invoice.invoiceNumber;

    const storedInvoice = await TenantBillingInvoice.findById(tenantInvoiceId).lean();
    expect(storedInvoice).toBeTruthy();
    expect(String(storedInvoice.companyId)).toBe(companyId);
    expect(storedInvoice.status).toBe('pending');

    const tenantDetailResponse = await request(app)
      .get(`/api/super-admin/tenants/${companyId}`)
      .set(auth(superAdminToken));
    expect(tenantDetailResponse.statusCode).toBe(200);
    expect(
      tenantDetailResponse.body.data.tenantInvoices.some(
        (invoice) => invoice.invoiceNumber === tenantInvoiceNumber
      )
    ).toBe(true);

    const tenantBillingResponse = await request(app)
      .get('/api/organization/subscription')
      .set(auth(adminToken));
    expect(tenantBillingResponse.statusCode).toBe(200);
    expect(
      tenantBillingResponse.body.data.subscriptionInvoices.some(
        (invoice) => invoice.invoiceNumber === tenantInvoiceNumber
      )
    ).toBe(true);

    const otherTenantBillingResponse = await request(app)
      .get('/api/organization/subscription')
      .set(auth(adminTwoToken));
    expect(otherTenantBillingResponse.statusCode).toBe(200);
    expect(
      otherTenantBillingResponse.body.data.subscriptionInvoices.some(
        (invoice) => invoice.invoiceNumber === tenantInvoiceNumber
      )
    ).toBe(false);

    const markPaidResponse = await request(app)
      .patch(`/api/super-admin/tenants/${companyId}/invoices/${tenantInvoiceId}`)
      .set(auth(superAdminToken))
      .send({ status: 'paid' });
    expect(markPaidResponse.statusCode).toBe(200);

    const refreshedSubscription = await Subscription.findOne({ companyId }).lean();
    expect(refreshedSubscription.paymentStatus).toBe('paid');

    const suspendTenantResponse = await request(app)
      .patch(`/api/super-admin/tenants/${companyId}/status`)
      .set(auth(superAdminToken))
      .send({ status: 'suspended', pauseReason: 'Manual billing hold' });
    expect(suspendTenantResponse.statusCode).toBe(200);

    const reactivateTenantResponse = await request(app)
      .patch(`/api/super-admin/tenants/${companyId}/status`)
      .set(auth(superAdminToken))
      .send({ status: 'active' });
    expect(reactivateTenantResponse.statusCode).toBe(200);
  });
});
