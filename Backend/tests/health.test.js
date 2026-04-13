const request = require('supertest');
const { createApp } = require('../src/app/createApp');
const EmailService = require('../utils/EmailService');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

describe('Health Check API', () => {
  let app;
  let originalMongoUri;
  let originalEmailEnv;

  beforeAll(() => {
    originalMongoUri = process.env.MONGO_URI;
    originalEmailEnv = {
      EMAIL_DELIVERY_MODE: process.env.EMAIL_DELIVERY_MODE,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      EMAIL_FROM: process.env.EMAIL_FROM,
    };
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
    process.env.NODE_ENV = 'test';
    process.env.EMAIL_DELIVERY_MODE = 'smtp';
    process.env.SMTP_HOST = '';
    process.env.SMTP_USER = '';
    process.env.SMTP_PASS = '';
    process.env.EMAIL_FROM = '';
    EmailService.resetCache();
    delete process.env.MONGO_URI;
    ({ app } = createApp({ nodeEnv: 'test' }));
  });

  afterAll(() => {
    if (originalMongoUri) {
      process.env.MONGO_URI = originalMongoUri;
    } else {
      delete process.env.MONGO_URI;
    }

    for (const [key, value] of Object.entries(originalEmailEnv)) {
      if (typeof value === 'undefined') {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it('should return 200 for health endpoint', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body.status).toBeDefined();
    expect(res.body.checks.email).toBe('degraded');
    expect(res.body.email).toEqual(
      expect.objectContaining({
        mode: 'smtp',
        smtpConfigured: false,
        smtpVerificationPassed: false,
        fromAddressConfigured: false,
        fromAddressValid: false,
        productionReady: false,
      })
    );
  });

  it('should return 200 for root endpoint', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toEqual(200);
    expect(res.body.status).toBe('success');
    expect(res.body.message).toContain('Trust Education CRM API Running');
  });
});
