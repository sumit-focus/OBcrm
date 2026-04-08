const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
process.env.FOLLOWUP_REMINDER_ENABLED = 'false';

const { createApp } = require('../src/app/createApp');
const Lead = require('../models/Lead');
const Notification = require('../models/Notification');
const AutomationRule = require('../models/AutomationRule');
const { createNotification } = require('../services/notification.service');
const { runReminderSweep } = require('../services/followUpReminder.service');
const { runAutomationEvent } = require('../services/automation.service');
const EmailService = require('../utils/EmailService');

jest.setTimeout(120000);

let mongoServer;
let app;
let adminToken;
let companyId;
let branchId;
let counselorUserId;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const registerCompany = async (payload) =>
  request(app).post('/api/auth/register/company').send(payload);

const createLeadWithOverdueFollowUp = async (key) => {
  const leadResponse = await request(app)
    .post('/api/leads')
    .set(auth(adminToken))
    .send({
      name: `Reminder Lead ${key}`,
      email: `reminder-${key}@example.com`,
      mobile: `98077${String(key).padStart(5, '0')}`.slice(0, 10),
      interestedFor: 'Study Abroad',
      courseLevel: 'Bachelor',
      stream: 'Science',
      branchId,
      assignedCounsellor: counselorUserId,
      preferredCountries: ['Australia'],
    });

  expect(leadResponse.statusCode).toBe(201);
  const leadId = String(leadResponse.body.data.lead._id);

  const followUpResponse = await request(app)
    .post(`/api/leads/${leadId}/followup`)
    .set(auth(adminToken))
    .send({
      scheduledAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      type: 'call',
      notes: `Reminder seed ${key}`,
    });

  expect(followUpResponse.statusCode).toBe(200);

  return {
    leadId,
    followUpId: String(followUpResponse.body.data.followUp._id),
  };
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  const companyResponse = await registerCompany({
    companyName: 'Polish Tenant',
    email: 'polish-admin@example.com',
    password: 'Password123!',
    name: 'Polish Admin',
    country: 'Nepal',
  });

  adminToken = companyResponse.body.data.token;
  companyId = String(companyResponse.body.data.user.companyId);

  const branchResponse = await request(app).get('/api/branches').set(auth(adminToken));
  branchId = String(branchResponse.body.data[0]._id);

  const counselorResponse = await request(app)
    .post('/api/auth/register')
    .set(auth(adminToken))
    .send({
      name: 'Reminder Counselor',
      email: 'reminder-counselor@example.com',
      password: 'Password123!',
      role: 'counselor',
      branchId,
    });

  expect(counselorResponse.statusCode).toBe(201);
  counselorUserId = String(counselorResponse.body.data.user._id || counselorResponse.body.data.user.id);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await Promise.all([
    Lead.deleteMany({ companyId }),
    Notification.deleteMany({ companyId }),
    AutomationRule.deleteMany({ companyId }),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Final Polish Notification Dedupe', () => {
  it('creates only one in-app notification when the same follow-up reminder is triggered 20 times', async () => {
    const consoleInfoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    const { leadId, followUpId } = await createLeadWithOverdueFollowUp(101);
    const eventKey = `followup-reminder:${companyId}:${counselorUserId}:${leadId}:${followUpId}`;

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await createNotification({
        companyId,
        userId: counselorUserId,
        type: 'reminder',
        title: 'Overdue follow-up reminder',
        message: 'Reminder stress test notification',
        entityType: 'lead',
        entityId: leadId,
        metadata: {
          followUpId,
          eventKey,
        },
      });
    }

    const notifications = await Notification.find({
      companyId,
      user: counselorUserId,
      entityId: leadId,
      title: 'Overdue follow-up reminder',
      'metadata.eventKey': eventKey,
    }).lean();

    expect(notifications).toHaveLength(1);

    const dedupeLogs = consoleInfoSpy.mock.calls.filter(
      (call) => call[0] === '[notification_dedupe] Reused existing notification'
    );
    expect(dedupeLogs).toHaveLength(19);
    expect(dedupeLogs[0][1]).toEqual(expect.objectContaining({ eventKey }));
  });

  it('does not resend follow-up emails or duplicate reminder notifications when the sweep is triggered repeatedly', async () => {
    const { leadId, followUpId } = await createLeadWithOverdueFollowUp(202);
    const emailConfiguredSpy = jest.spyOn(EmailService, 'isConfigured').mockReturnValue(true);
    const sendReminderSpy = jest
      .spyOn(EmailService, 'sendFollowUpReminder')
      .mockResolvedValue({ messageId: 'followup-reminder-1' });

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await runReminderSweep();
    }

    const refreshedLead = await Lead.findById(leadId).lean();
    const reminderNotifications = await Notification.find({
      companyId,
      entityId: leadId,
      title: 'Overdue follow-up reminder',
    }).lean();

    expect(emailConfiguredSpy).toHaveBeenCalled();
    expect(sendReminderSpy).toHaveBeenCalledTimes(1);
    expect(reminderNotifications).toHaveLength(1);
    expect(reminderNotifications[0].metadata.eventKey).toBe(
      `followup-reminder:${companyId}:${counselorUserId}:${leadId}:${followUpId}`
    );
    expect(refreshedLead.followUps[0].reminderMeta.reminderCount).toBe(1);
  });

  it('dedupes repeated automation notification events so the assignee only receives one notification', async () => {
    const consoleInfoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});

    await AutomationRule.create({
      companyId,
      branchId,
      name: 'Repeat-safe assignee notify',
      key: 'repeat-safe-assignee-notify',
      module: 'leads',
      triggerEvent: 'lead.created',
      isActive: true,
      actions: [
        {
          type: 'notify_assignee',
          config: {
            title: 'Automation assignment alert',
            message: 'This automation should only notify once.',
          },
        },
      ],
    });

    const lead = await Lead.create({
      companyId,
      branchId,
      name: 'Automation Lead',
      firstName: 'Automation',
      lastName: 'Lead',
      mobile: '9812345678',
      phone: '9812345678',
      interestedFor: 'Study Abroad',
      courseLevel: 'Masters',
      stream: 'Business',
      assignedCounsellor: counselorUserId,
      assignedTo: counselorUserId,
      ownerUserId: counselorUserId,
      status: 'new',
      followUps: [],
    });

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await runAutomationEvent({
        companyId,
        branchId,
        triggerEvent: 'lead.created',
        module: 'leads',
        target: lead,
        actor: null,
        context: {
          entityId: lead._id,
          entityType: 'leads',
        },
      });
    }

    const notifications = await Notification.find({
      companyId,
      user: counselorUserId,
      entityId: lead._id,
      title: 'Automation assignment alert',
    }).lean();

    expect(notifications).toHaveLength(1);

    const dedupeLogs = consoleInfoSpy.mock.calls.filter(
      (call) => call[0] === '[notification_dedupe] Reused existing notification'
    );
    expect(dedupeLogs.length).toBeGreaterThanOrEqual(19);
    expect(dedupeLogs[0][1]).toEqual(
      expect.objectContaining({
        eventKey: expect.stringContaining('repeat-safe-assignee-notify'),
      })
    );
  });
});
