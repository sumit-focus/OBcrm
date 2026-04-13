jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

const nodemailer = require('nodemailer');
const EmailService = require('../utils/EmailService');

const ORIGINAL_ENV = process.env;

describe('EmailService SMTP delivery behavior', () => {
  beforeEach(() => {
    process.env = {
      ...ORIGINAL_ENV,
      NODE_ENV: 'production',
      EMAIL_DELIVERY_MODE: 'smtp',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'mailer@example.com',
      SMTP_PASS: 'secret-password',
      EMAIL_FROM: 'Trust Education CRM <mailer@example.com>',
    };
    EmailService.resetCache();
    jest.clearAllMocks();
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    EmailService.resetCache();
    jest.restoreAllMocks();
  });

  it('retries transient SMTP failures once and returns structured sent metadata', async () => {
    const sendMail = jest
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error('socket timed out'), {
          code: 'ETIMEDOUT',
        })
      )
      .mockResolvedValueOnce({
        messageId: 'message-123',
        accepted: ['tenant.owner@example.com'],
        rejected: [],
        response: '250 Accepted',
      });

    nodemailer.createTransport.mockReturnValue({
      sendMail,
      verify: jest.fn().mockResolvedValue(true),
    });

    const delivery = await EmailService.send({
      to: 'tenant.owner@example.com',
      subject: 'Invite',
      html: '<p>Welcome</p>',
      text: 'Welcome',
    });

    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(delivery.status).toBe('sent');
    expect(delivery.transportMode).toBe('smtp');
    expect(delivery.messageId).toBe('message-123');
    expect(delivery.attemptedAt).toBeInstanceOf(Date);
  });

  it('records degraded readiness instead of throwing when startup SMTP verification times out', async () => {
    nodemailer.createTransport.mockReturnValue({
      sendMail: jest.fn(),
      verify: jest.fn().mockRejectedValue(
        Object.assign(new Error('socket timed out'), {
          code: 'ETIMEDOUT',
          command: 'CONN',
        })
      ),
      close: jest.fn(),
    });

    const readiness = await EmailService.reportStartupStatus({
      failOnError: false,
      verifySmtp: true,
      reason: 'startup-test',
    });

    expect(readiness.mode).toBe('smtp');
    expect(readiness.smtpConfigured).toBe(true);
    expect(readiness.smtpVerificationPassed).toBe(false);
    expect(readiness.productionReady).toBe(false);
    expect(readiness.lastError).toMatchObject({
      code: 'ETIMEDOUT',
      command: 'CONN',
      message:
        'SMTP connection timed out. Check SMTP host, port, and network reachability.',
    });
  });

  it('recovers live smtp delivery on a later send after startup verification failed', async () => {
    const verify = jest
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error('socket timed out'), {
          code: 'ETIMEDOUT',
          command: 'CONN',
        })
      )
      .mockResolvedValueOnce(true);
    const sendMail = jest.fn().mockResolvedValue({
      messageId: 'message-456',
      accepted: ['tenant.owner@example.com'],
      rejected: [],
      response: '250 Accepted',
    });

    nodemailer.createTransport.mockReturnValue({
      sendMail,
      verify,
      close: jest.fn(),
    });

    const startupReadiness = await EmailService.reportStartupStatus({
      failOnError: false,
      verifySmtp: true,
      reason: 'startup-test',
    });
    expect(startupReadiness.productionReady).toBe(false);

    const delivery = await EmailService.send({
      to: 'tenant.owner@example.com',
      subject: 'Invite',
      html: '<p>Welcome</p>',
      text: 'Welcome',
    });

    expect(verify).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(delivery.messageId).toBe('message-456');
    expect(EmailService.getReadiness()).toMatchObject({
      smtpVerificationPassed: true,
      productionReady: true,
      lastError: null,
    });
  });

  it('does not retry permanent SMTP auth failures and surfaces a safe admin-facing error', async () => {
    const sendMail = jest.fn().mockRejectedValue(
      Object.assign(new Error('535 bad auth'), {
        code: 'EAUTH',
        responseCode: 535,
      })
    );

    nodemailer.createTransport.mockReturnValue({
      sendMail,
      verify: jest.fn().mockResolvedValue(true),
    });

    await expect(
      EmailService.send({
        to: 'tenant.owner@example.com',
        subject: 'Invite',
        html: '<p>Welcome</p>',
        text: 'Welcome',
      })
    ).rejects.toMatchObject({
      code: 'EAUTH',
      errorMessageSafe:
        'SMTP authentication failed. Check SMTP credentials, sender permissions, and EMAIL_FROM.',
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
