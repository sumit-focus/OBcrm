const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app/createApp');
const Invoice = require('../models/Invoice');

jest.setTimeout(120000);

let mongoServer;
let app;
let adminToken;
let accountantToken;
let companyId;
let otherCompanyId;
let branchId;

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
    companyName: 'Invoice Tenant One',
    email: 'invoice-admin@example.com',
    password: 'Password123!',
    name: 'Invoice Admin',
    country: 'Nepal',
  });

  adminToken = companyOne.body.data.token;
  companyId = String(companyOne.body.data.user.companyId);

  const branches = await request(app).get('/api/branches').set(auth(adminToken));
  branchId = String(branches.body.data[0]._id);

  await request(app)
    .post('/api/auth/register')
    .set(auth(adminToken))
    .send({
      name: 'Invoice Accountant',
      email: 'invoice-accountant@example.com',
      password: 'Password123!',
      role: 'accountant',
      branchId,
    });

  accountantToken = (await login('invoice-accountant@example.com', 'Password123!')).body.data.token;

  const companyTwo = await registerCompany({
    companyName: 'Invoice Tenant Two',
    email: 'invoice-admin-two@example.com',
    password: 'Password123!',
    name: 'Invoice Admin Two',
    country: 'Nepal',
  });
  otherCompanyId = String(companyTwo.body.data.user.companyId);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Invoice numbering', () => {
  it('avoids global invoice number collisions across tenants', async () => {
    const studentCreate = await request(app)
      .post('/api/students')
      .set(auth(adminToken))
      .send({
        fullName: 'Invoice Student',
        email: 'invoice-student@example.com',
        phone: '9804444444',
        branchId,
        interestedCourse: 'MBA',
        interestedCountries: ['Canada'],
      });

    expect(studentCreate.statusCode).toBe(201);
    const studentId = String(studentCreate.body.data._id);

    const applicantCreate = await request(app)
      .post('/api/applicants')
      .set(auth(adminToken))
      .send({
        studentId,
        universityName: 'Invoice University',
        country: 'Canada',
        courseName: 'MBA',
        intakeMonth: 'September',
        intakeYear: 2026,
      });

    expect(applicantCreate.statusCode).toBe(201);
    const applicantId = String(applicantCreate.body.data._id);

    const conflictingInvoiceNumber = `INV-${new Date().getFullYear()}-0001`;
    await Invoice.create({
      companyId: otherCompanyId,
      studentId: new mongoose.Types.ObjectId(),
      invoiceNumber: conflictingInvoiceNumber,
      items: [{ description: 'Existing remote invoice', amount: 50 }],
      subTotal: 50,
      totalAmount: 50,
      currency: 'USD',
      status: 'draft',
    });

    const invoiceCreate = await request(app)
      .post('/api/invoices')
      .set(auth(accountantToken))
      .send({
        studentId,
        applicantId,
        items: [{ description: 'Application clearance fee', amount: 125 }],
        subTotal: 125,
        taxPercentage: 0,
        totalAmount: 125,
        currency: 'USD',
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      });

    expect(invoiceCreate.statusCode).toBe(201);
    expect(invoiceCreate.body.data.invoiceNumber).not.toBe(conflictingInvoiceNumber);
    expect(invoiceCreate.body.data.invoiceNumber).toMatch(
      new RegExp(`^INV-${new Date().getFullYear()}-`)
    );
  });
});
