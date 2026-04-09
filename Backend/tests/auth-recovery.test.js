const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app/createApp');

jest.setTimeout(120000);

let mongoServer;
let app;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGO_URI);
  ({ app } = createApp({ nodeEnv: 'test' }));

  await request(app).post('/api/auth/register/company').send({
    companyName: 'Recovery Tenant',
    email: 'recovery@example.com',
    password: 'Password123!',
    name: 'Recovery Admin',
    country: 'Nepal',
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Password recovery flow', () => {
  it('prepares a reset token and accepts the new password', async () => {
    const forgotResponse = await request(app).post('/api/auth/forgot-password').send({
      email: 'recovery@example.com',
    });

    expect(forgotResponse.statusCode).toBe(200);
    expect(forgotResponse.body.data?.recovery?.resetToken).toBeTruthy();

    const resetResponse = await request(app).post('/api/auth/reset-password').send({
      token: forgotResponse.body.data.recovery.resetToken,
      password: 'NewPassword123!',
    });

    expect(resetResponse.statusCode).toBe(200);

    const loginResponse = await request(app).post('/api/auth/login').send({
      email: 'recovery@example.com',
      password: 'NewPassword123!',
    });

    expect(loginResponse.statusCode).toBe(200);
    expect(loginResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/token=/)])
    );
  });
});
