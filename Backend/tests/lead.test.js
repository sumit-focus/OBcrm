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
const Subscription = require('../models/Subscription');
const TenantBillingInvoice = require('../models/TenantBillingInvoice');
const User = require('../models/User');
const DashboardConfig = require('../models/DashboardConfig');
const SLAConfig = require('../models/SLAConfig');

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

const buildFutureDateForDay = (dayOfWeek, hour = 10, minute = 0) => {
  const now = new Date();
  const candidate = new Date(now);
  candidate.setSeconds(0, 0);
  candidate.setDate(
    now.getDate() + ((7 + dayOfWeek - now.getDay()) % 7 || 7)
  );
  candidate.setHours(hour, minute, 0, 0);
  return candidate;
};

const buildFutureWorkingDateBeyondHours = (minimumHours, workingDays = [1, 2, 3, 4, 5]) => {
  const now = new Date();
  for (let offset = 1; offset <= 21; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(10, 0, 0, 0);

    const diffHours = (candidate.getTime() - now.getTime()) / (60 * 60 * 1000);
    if (workingDays.includes(candidate.getDay()) && diffHours > minimumHours) {
      return candidate;
    }
  }

  return buildFutureDateForDay(2, 10, 0);
};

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
        notes: 'Warm website enquiry',
      });

    expect(createResponse.statusCode).toBe(201);
    leadBranchOneId = String(createResponse.body.data.lead._id);
    expect(createResponse.body.data.assignments).toHaveLength(1);

    const leadInDb = await Lead.findById(leadBranchOneId).lean();
    expect(String(leadInDb.companyId)).toBe(companyId);
    expect(leadInDb.status).toBe('new');
    expect(leadInDb.stage).toBe(1);
    expect(leadInDb.notes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          content: 'Warm website enquiry',
        }),
      ])
    );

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
  });

  it('requires the next follow-up unless the outcome is terminal and respects configured working windows', async () => {
    await SLAConfig.findOneAndUpdate(
      { companyId },
      {
        $set: {
          maxHoursBetweenFollowUps: 24,
          workingDays: [1, 2, 3, 4, 5],
          workingHoursStart: '09:00',
          workingHoursEnd: '18:00',
        },
      },
      { upsert: true, new: true }
    );

    const followUpResponse = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followup`)
      .set(auth(adminToken))
      .send({
        scheduledAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        type: 'call',
        notes: 'Compliance follow-up',
      });

    expect(followUpResponse.statusCode).toBe(200);
    const followUpId = String(followUpResponse.body.data.followUp._id);

    const missingNextDate = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${followUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Reached the lead but need another call',
        outcomeType: 'next_followup_needed',
      });
    expect(missingNextDate.statusCode).toBe(400);
    expect(missingNextDate.body.message).toMatch(/Next follow-up date is required/i);

    const outsideWorkingHours = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${followUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Reached the lead but need another call',
        outcomeType: 'next_followup_needed',
        nextFollowUpDate: buildFutureDateForDay(2, 21, 0).toISOString(),
      });
    expect(outsideWorkingHours.statusCode).toBe(400);
    expect(outsideWorkingHours.body.message).toMatch(/working hours/i);

    const outsideWorkingDays = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${followUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Reached the lead but need another call',
        outcomeType: 'next_followup_needed',
        nextFollowUpDate: buildFutureDateForDay(0, 10, 0).toISOString(),
      });
    expect(outsideWorkingDays.statusCode).toBe(400);
    expect(outsideWorkingDays.body.message).toMatch(/working days/i);

    const beyondMaxWindow = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${followUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Reached the lead but need another call',
        outcomeType: 'next_followup_needed',
        nextFollowUpDate: buildFutureWorkingDateBeyondHours(24).toISOString(),
      });
    expect(beyondMaxWindow.statusCode).toBe(400);
    expect(beyondMaxWindow.body.message).toMatch(/within 24 hours/i);

    const terminalCompletion = await request(app)
      .post(`/api/leads/${leadBranchOneId}/followups/${followUpId}/complete`)
      .set(auth(adminToken))
      .send({
        notes: 'Lead is no longer interested.',
        outcomeType: 'closed_not_interested',
      });
    expect(terminalCompletion.statusCode).toBe(200);
  });

  it('stores follow-up rules and exposes tenant workflow configuration in the lead profile', async () => {
    const rulesResponse = await request(app)
      .put('/api/organization/followup-rules')
      .set(auth(adminToken))
      .send({
        workingDays: [1, 2, 3, 4, 5],
        startHour: '10:00',
        endHour: '18:00',
        slotInterval: 30,
        reminderLeadMinutes: 45,
        reminderFrequencyMinutes: 120,
        escalationAfterMinutes: 240,
        escalationRoleKeys: ['manager', 'application_officer'],
        mandatoryNextFollowUp: true,
        allowBranchOverrides: true,
      });

    expect(rulesResponse.statusCode).toBe(200);

    const rulesFetch = await request(app)
      .get('/api/organization/followup-rules')
      .set(auth(adminToken));

    expect(rulesFetch.statusCode).toBe(200);
    expect(rulesFetch.body.data.tenantRules.mandatoryNextFollowUp).toBe(true);
    expect(rulesFetch.body.data.tenantRules.allowBranchOverrides).toBe(true);

    const stageResponse = await request(app)
      .post('/api/funnel/settings/stages')
      .set(auth(adminToken))
      .send({
        key: 'documents_review',
        name: 'Documents Review',
        order: 20,
        responsibleRole: 'application_officer',
        notifyOnEntry: true,
        autoCreateFollowup: true,
        slaHours: 6,
      });

    expect(stageResponse.statusCode).toBe(200);
    expect(stageResponse.body.data.stage.responsibleRole).toBe('application_officer');
    expect(stageResponse.body.data.stage.autoCreateFollowup).toBe(true);

    const settingsResponse = await request(app)
      .get('/api/funnel/settings')
      .set(auth(adminToken));

    expect(settingsResponse.statusCode).toBe(200);
    expect(
      settingsResponse.body.data.stages.some((stage) => stage.key === 'documents_review')
    ).toBe(true);

    const detailResponse = await request(app)
      .get(`/api/leads/${leadBranchOneId}`)
      .set(auth(adminToken));

    expect(detailResponse.statusCode).toBe(200);
    expect(detailResponse.body.data.followUpPolicy.mandatoryNextFollowUp).toBe(true);
    expect(detailResponse.body.data.stageJourney.availableStages.length).toBeGreaterThan(0);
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

describe('Application Lookup Console', () => {
  it('lists, updates, bulk-updates, saves views, exports, and enforces tenant isolation', async () => {
    const lookupResponse = await request(app)
      .get('/api/applications/lookup')
      .set(auth(applicationOfficerToken));

    expect(lookupResponse.statusCode).toBe(200);
    expect(lookupResponse.body.data.rows.some((row) => row._id === applicantId)).toBe(true);

    const patchResponse = await request(app)
      .patch(`/api/applications/lookup/${applicantId}`)
      .set(auth(applicationOfficerToken))
      .send({
        priority: 'urgent',
        visaStatus: 'filed',
        remarks: 'Lookup inline update',
      });

    expect(patchResponse.statusCode).toBe(200);
    expect(patchResponse.body.data.row.priority).toBe('urgent');
    expect(patchResponse.body.data.row.visaStatus).toBe('filed');

    const bulkResponse = await request(app)
      .post('/api/applications/lookup/bulk-update')
      .set(auth(adminToken))
      .send({
        applicationIds: [applicantId],
        paymentStatus: 'paid',
        priority: 'high',
      });

    expect(bulkResponse.statusCode).toBe(200);
    expect(bulkResponse.body.data.updatedCount).toBe(1);

    const viewResponse = await request(app)
      .post('/api/applications/lookup/views')
      .set(auth(adminToken))
      .send({
        name: 'Urgent Cases',
        filters: {
          priority: 'high',
        },
      });

    expect(viewResponse.statusCode).toBe(200);
    expect(viewResponse.body.data.view.name).toBe('Urgent Cases');

    const savedViews = await request(app)
      .get('/api/applications/lookup/views')
      .set(auth(adminToken));

    expect(savedViews.statusCode).toBe(200);
    expect(savedViews.body.data.views.some((view) => view.name === 'Urgent Cases')).toBe(true);

    const exportResponse = await request(app)
      .get('/api/applications/lookup/export')
      .set(auth(adminToken));

    expect(exportResponse.statusCode).toBe(200);
    expect(exportResponse.text).toMatch(/Applicant Name/);

    const otherTenantLookup = await request(app)
      .get('/api/applications/lookup')
      .set(auth(adminTwoToken));

    expect(otherTenantLookup.statusCode).toBe(200);
    expect(otherTenantLookup.body.data.rows.some((row) => row._id === applicantId)).toBe(false);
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
