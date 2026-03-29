const request = require('supertest');
const { createApp } = require('../src/app/createApp');

describe('Health Check API', () => {
  let app;

  beforeAll(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
    process.env.NODE_ENV = 'test';
    ({ app } = createApp({ nodeEnv: 'test' }));
  });

  it('should return 200 for health endpoint', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body.status).toBeDefined();
  });

  it('should return 200 for root endpoint', async () => {
    const res = await request(app).get('/');
    expect(res.statusCode).toEqual(200);
    expect(res.body.status).toBe('success');
    expect(res.body.message).toContain('Trust Education CRM API Running');
  });
});
