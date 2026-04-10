#!/usr/bin/env node
/* eslint-disable no-console */

const path = require('path');
const dotenv = require('dotenv');

[
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../.env'),
].forEach((envPath) => {
  dotenv.config({ path: envPath, override: false });
});

const mongoose = require('mongoose');

const Applicant = require('../models/Applicant');
const Branch = require('../models/Branch');
const BulkImportLog = require('../models/BulkImportLog');
const Company = require('../models/Company');
const Course = require('../models/Course');
const Invoice = require('../models/Invoice');
const Lead = require('../models/Lead');
const Notification = require('../models/Notification');
const Student = require('../models/Student');
const TransferRequest = require('../models/TransferRequest');
const University = require('../models/University');
const User = require('../models/User');
const VisaApplication = require('../models/VisaApplication');
const { ensureCompanySaaSSetup } = require('../services/tenantProvisioning.service');

const MONGO_URI = process.env.MONGO_URI;
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || 'Trust@2026!';

const DEMO_TENANTS = [
  {
    key: 'trust',
    companyId: 'COMP_TRUST_DEMO',
    name: 'Trust Education Demo',
    email: 'ops@trusteducationdemo.com',
    country: 'Nepal',
    timezone: 'Asia/Kathmandu',
    website: 'https://trusteducationdemo.com',
    primaryColor: '#0f766e',
    secondaryColor: '#0f172a',
    accentColor: '#2dd4bf',
    extraBranches: [
      {
        name: 'Kathmandu Branch',
        code: 'KTM',
        city: 'Kathmandu',
        country: 'Nepal',
      },
      {
        name: 'Pokhara Branch',
        code: 'PKR',
        city: 'Pokhara',
        country: 'Nepal',
      },
    ],
  },
  {
    key: 'northstar',
    companyId: 'COMP_NORTHSTAR_DEMO',
    name: 'North Star Education Demo',
    email: 'ops@northstaredu-demo.com',
    country: 'Nepal',
    timezone: 'Asia/Kathmandu',
    website: 'https://northstaredu-demo.com',
    primaryColor: '#1d4ed8',
    secondaryColor: '#0f172a',
    accentColor: '#f59e0b',
    extraBranches: [
      {
        name: 'Lalitpur Branch',
        code: 'LTP',
        city: 'Lalitpur',
        country: 'Nepal',
      },
    ],
  },
];

const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const addHours = (date, hours) => {
  const next = new Date(date);
  next.setHours(next.getHours() + hours);
  return next;
};

const requireMongoUri = () => {
  if (!MONGO_URI) {
    throw new Error('MONGO_URI is required to run the demo seed.');
  }
};

const assertSafeExecution = () => {
  if (
    String(process.env.NODE_ENV || '').trim().toLowerCase() === 'production' &&
    String(process.env.ALLOW_PRODUCTION_DEMO_SEED || '')
      .trim()
      .toLowerCase() !== 'true'
  ) {
    throw new Error(
      'Refusing to run demo seed in production without ALLOW_PRODUCTION_DEMO_SEED=true.'
    );
  }
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const ensureCompany = async (config) => {
  let company =
    (await Company.findOne({ companyId: config.companyId })) ||
    (await Company.findOne({ email: normalizeEmail(config.email) }));

  if (!company) {
    company = new Company({
      companyId: config.companyId,
      name: config.name,
      email: normalizeEmail(config.email),
      country: config.country,
      timezone: config.timezone,
      website: config.website,
      industry: 'Education',
      subscription: {
        plan: 'enterprise',
        status: 'active',
      },
      limits: {
        maxUsers: 100,
        maxStudents: 10000,
        maxCounselors: 200,
        storageGB: 100,
      },
      settings: {
        currency: 'USD',
        theme: 'light',
        primaryColor: config.primaryColor,
        secondaryColor: config.secondaryColor,
        accentColor: config.accentColor,
        fontFamily: 'DM Sans',
        supportEmail: normalizeEmail(config.email),
        transferApprovalRequired: false,
        branchVisibilityMode: 'shared',
        entityNaming: {
          consultancyLabel: 'Client',
          testPrepLabel: 'Student',
        },
      },
      billing: {
        billingEmail: normalizeEmail(config.email),
        companyName: config.name,
      },
      isActive: true,
    });
  } else {
    company.name = config.name;
    company.email = normalizeEmail(config.email);
    company.country = config.country;
    company.timezone = config.timezone;
    company.website = config.website;
    company.subscription = {
      ...(company.subscription || {}),
      plan: 'enterprise',
      status: 'active',
    };
    company.settings = {
      ...(company.settings || {}),
      currency: 'USD',
      theme: 'light',
      primaryColor: config.primaryColor,
      secondaryColor: config.secondaryColor,
      accentColor: config.accentColor,
      fontFamily: 'DM Sans',
      supportEmail: normalizeEmail(config.email),
      transferApprovalRequired: false,
      branchVisibilityMode: 'shared',
      entityNaming: {
        consultancyLabel:
          company.settings?.entityNaming?.consultancyLabel || 'Client',
        testPrepLabel: company.settings?.entityNaming?.testPrepLabel || 'Student',
      },
    };
    company.isActive = true;
  }

  await company.save();
  await ensureCompanySaaSSetup(company._id);

  const headOffice = await Branch.findOne({ companyId: company._id, isHeadOffice: true });
  if (!headOffice) {
    throw new Error(`Head office branch missing for ${company.name}.`);
  }

  const extraBranches = [];
  for (const branchConfig of config.extraBranches || []) {
    const branch = await Branch.findOneAndUpdate(
      { companyId: company._id, name: branchConfig.name },
      {
        $set: {
          code: branchConfig.code,
          city: branchConfig.city,
          country: branchConfig.country,
          location: branchConfig.city,
          isActive: true,
          visibility: 'tenant',
        },
        $setOnInsert: {
          companyId: company._id,
        },
      },
      { new: true, upsert: true, runValidators: true }
    );
    extraBranches.push(branch);
  }

  company.headOfficeBranchId = headOffice._id;
  await company.save();

  return {
    company,
    headOffice,
    branches: [headOffice, ...extraBranches],
  };
};

const clearCompanyDemoData = async (companyId) => {
  await Promise.all([
    Applicant.deleteMany({ companyId }),
    BulkImportLog.deleteMany({ companyId }),
    Course.deleteMany({ companyId }),
    Invoice.deleteMany({ companyId }),
    Lead.deleteMany({ companyId }),
    Notification.deleteMany({ companyId }),
    Student.deleteMany({ companyId }),
    TransferRequest.deleteMany({ companyId }),
    University.deleteMany({ companyId }),
    VisaApplication.deleteMany({ companyId }),
  ]);
};

const upsertUser = async ({
  companyId,
  branchId,
  accessibleBranchIds = [],
  email,
  name,
  role,
  primaryRoleKey,
  isHeadOffice = false,
  managerEnabled = false,
}) => {
  const normalizedEmail = normalizeEmail(email);
  let user = await User.findOne({ companyId, email: normalizedEmail }).select('+password');

  if (!user) {
    user = new User({ companyId, email: normalizedEmail });
  }

  user.name = name;
  user.companyId = companyId;
  user.branchId = branchId;
  user.accessibleBranchIds = accessibleBranchIds;
  user.additionalBranchIds = [];
  user.role = role;
  user.primaryRoleKey = primaryRoleKey;
  user.isHeadOffice = isHeadOffice;
  user.managerEnabled = managerEnabled;
  user.isActive = true;
  user.loginAttempts = 0;
  user.lockUntil = null;
  user.password = DEMO_PASSWORD;

  await user.save();
  return user;
};

const createTrustDemoData = async ({
  company,
  headOffice,
  branches,
  users,
}) => {
  const now = new Date();
  const kathmanduBranch = branches.find((branch) => branch.name === 'Kathmandu Branch') || headOffice;
  const pokharaBranch = branches.find((branch) => branch.name === 'Pokhara Branch') || headOffice;

  const university1 = await University.create({
    companyId: company._id,
    name: 'Swinburne University of Technology',
    country: 'Australia',
    city: 'Melbourne',
    website: 'https://www.swinburne.edu.au',
    intakeMonths: ['February', 'July'],
    englishRequirements: 'IELTS 6.0 overall',
    isActive: true,
  });

  const university2 = await University.create({
    companyId: company._id,
    name: 'University of Hertfordshire',
    country: 'United Kingdom',
    city: 'Hatfield',
    website: 'https://www.herts.ac.uk',
    intakeMonths: ['January', 'September'],
    englishRequirements: 'IELTS 6.0 overall',
    isActive: true,
  });

  await Course.create({
    companyId: company._id,
    universityId: university1._id,
    name: 'Master of Information Technology',
    level: 'Postgraduate',
    discipline: 'Technology',
    feeAmount: 23500,
    currency: 'AUD',
    intakeMonths: ['February', 'July'],
    country: 'Australia',
    campus: 'Melbourne',
    isActive: true,
  });

  await Course.create({
    companyId: company._id,
    universityId: university2._id,
    name: 'BSc Computer Science',
    level: 'Bachelor',
    discipline: 'Technology',
    feeAmount: 15500,
    currency: 'GBP',
    intakeMonths: ['January', 'September'],
    country: 'United Kingdom',
    campus: 'Hatfield',
    isActive: true,
  });

  await BulkImportLog.create({
    companyId: company._id,
    branchId: headOffice._id,
    module: 'universities',
    mode: 'execute',
    fileName: 'trust-demo-universities.json',
    status: 'completed',
    totalRows: 2,
    successCount: 2,
    failedCount: 0,
    executedBy: users.tenantAdmin._id,
  });

  const leadConfigs = [
    {
      firstName: 'Aarav',
      lastName: 'Shrestha',
      email: 'aarav.shrestha@example.com',
      phone: '9800000001',
      source: 'website',
      sourceType: 'website_form',
      status: 'contacted',
      branch: kathmanduBranch,
      assignee: users.counsellor,
      secondaryAssignees: [users.secondCounsellor],
      preferredCountries: ['Australia'],
      courseLevel: 'Bachelor',
      interestedCourse: 'Computer Science',
      budget: 22000,
      followUps: [
        {
          scheduledAt: addHours(now, -5),
          scheduledBy: users.frontdesk._id,
          type: 'call',
          notes: 'Initial outreach after website enquiry.',
          status: 'overdue',
          counsellorName: users.counsellor.name,
          reminderMeta: {
            isOverdue: true,
            lastReminderSentAt: addHours(now, -2),
            reminderCount: 1,
            reminderStatus: 'sent',
            history: [
              {
                sentAt: addHours(now, -2),
                status: 'sent',
                message: 'Reminder sent to assigned counsellor.',
              },
            ],
          },
        },
      ],
    },
    {
      firstName: 'Kiran',
      lastName: 'Bhandari',
      email: 'kiran.bhandari@example.com',
      phone: '9800000005',
      source: 'facebook',
      sourceType: 'manual_entry',
      status: 'qualified',
      branch: kathmanduBranch,
      assignee: users.manager,
      preferredCountries: ['Canada'],
      courseLevel: 'Postgraduate',
      interestedCourse: 'Project Management',
      budget: 28000,
      priority: 'urgent',
      extraLeadFields: {
        leadCategory: 'hot',
        aiScore: 92,
        aiScoreLabel: 'high_intent',
        leadTemperature: 'high_intent',
        isHot: true,
      },
      followUps: [
        {
          scheduledAt: addHours(now, 2),
          scheduledBy: users.manager._id,
          type: 'call',
          notes: 'High-intent lead due today for scholarship discussion.',
          status: 'pending',
          counsellorName: users.manager.name,
        },
      ],
    },
    {
      firstName: 'Maya',
      lastName: 'Gurung',
      email: 'maya.gurung@example.com',
      phone: '9800000002',
      source: 'referral',
      sourceType: 'manual_entry',
      status: 'qualified',
      branch: kathmanduBranch,
      assignee: users.secondCounsellor,
      preferredCountries: ['United Kingdom'],
      courseLevel: 'Postgraduate',
      interestedCourse: 'Business Analytics',
      budget: 26000,
      followUps: [
        {
          scheduledAt: addDays(now, -2),
          scheduledBy: users.tenantAdmin._id,
          type: 'email',
          notes: 'Requested academic transcripts.',
          status: 'completed',
          completedAt: addDays(now, -1),
          completedBy: users.secondCounsellor._id,
          outcomeType: 'next_followup_needed',
          completionNotes: 'Student shared draft SOP and transcripts.',
          counsellorName: users.secondCounsellor.name,
        },
        {
          scheduledAt: addHours(now, 18),
          scheduledBy: users.secondCounsellor._id,
          type: 'meeting',
          notes: 'Document review session.',
          status: 'pending',
          counsellorName: users.secondCounsellor.name,
        },
      ],
    },
    {
      firstName: 'Nabin',
      lastName: 'Karki',
      email: 'nabin.karki@example.com',
      phone: '9800000003',
      source: 'walk-in',
      sourceType: 'manual_entry',
      status: 'application_started',
      branch: pokharaBranch,
      assignee: users.counsellor,
      preferredCountries: ['Australia'],
      courseLevel: 'Postgraduate',
      interestedCourse: 'Master of Information Technology',
      budget: 24000,
      followUps: [
        {
          scheduledAt: addDays(now, 2),
          scheduledBy: users.counsellor._id,
          type: 'whatsapp',
          notes: 'Check application form progress.',
          status: 'pending',
          counsellorName: users.counsellor.name,
        },
      ],
    },
    {
      firstName: 'Sanjana',
      lastName: 'Rai',
      email: 'sanjana.rai@example.com',
      phone: '9800000004',
      source: 'instagram',
      sourceType: 'manual_entry',
      status: 'new',
      branch: kathmanduBranch,
      assignee: users.frontdesk,
      preferredCountries: ['Canada'],
      courseLevel: 'Diploma',
      interestedCourse: 'Hospitality Management',
      budget: 18000,
      followUps: [],
    },
    {
      firstName: 'Pema',
      lastName: 'Sherpa',
      email: 'pema.sherpa@example.com',
      phone: '9800000006',
      source: 'referral',
      sourceType: 'manual_entry',
      status: 'lost',
      branch: pokharaBranch,
      assignee: users.secondCounsellor,
      preferredCountries: ['United Kingdom'],
      courseLevel: 'Bachelor',
      interestedCourse: 'Hospitality Management',
      budget: 21000,
      priority: 'stale',
      extraLeadFields: {
        lostReasonLabel: 'Budget mismatch',
      },
      followUps: [
        {
          scheduledAt: addDays(now, -4),
          scheduledBy: users.secondCounsellor._id,
          type: 'call',
          notes: 'Budget alignment discussion before closure.',
          status: 'completed',
          completedAt: addDays(now, -3),
          completedBy: users.secondCounsellor._id,
          outcomeType: 'closed_lost',
          completionNotes: 'Lead closed as lost because the available budget did not match shortlisted options.',
          closingReason: 'Budget mismatch',
          counsellorName: users.secondCounsellor.name,
        },
      ],
    },
  ];

  const leads = [];
  for (const config of leadConfigs) {
    const lead = new Lead({
      companyId: company._id,
      branchId: config.branch._id,
      activeBranchId: config.branch._id,
      branchName: config.branch.name,
      createdByUser: users.tenantAdmin._id,
      ownerUserId: config.assignee._id,
      firstName: config.firstName,
      lastName: config.lastName,
      email: config.email,
      phone: config.phone,
      mobile: config.phone,
      source: config.source,
      sourceType: config.sourceType,
      campaign: 'Demo Seed',
      preferredCountries: config.preferredCountries,
      preferredStudyLevel: config.courseLevel,
      courseLevel: config.courseLevel,
      interestedCourse: config.interestedCourse,
      budget: config.budget,
      status: config.status,
      assignedCounsellor: config.assignee._id,
      assignedTo: config.assignee._id,
      primaryAssigneeId: config.assignee._id,
      assigneeIds: [
        config.assignee._id,
        ...((config.secondaryAssignees || []).map((user) => user._id)),
      ],
      followUps: config.followUps,
      notes: [
        {
          content: 'Seeded demo note for dashboard and follow-up verification.',
          createdBy: users.tenantAdmin._id,
        },
      ],
      activities: [
        {
          type: 'lead_created',
          description: 'Lead created by scoped demo seed.',
          performedBy: users.tenantAdmin._id,
        },
      ],
      ...(config.extraLeadFields || {}),
    });
    await lead.save();
    leads.push(lead);
  }

  const student1 = await Student.create({
    companyId: company._id,
    branchId: kathmanduBranch._id,
    branchName: kathmanduBranch.name,
    createdByUser: users.tenantAdmin._id,
    leadId: leads[1]._id,
    fullName: 'Maya Gurung',
    firstName: 'Maya',
    lastName: 'Gurung',
    email: 'maya.gurung@example.com',
    phone: '9800000002',
    mobile: '9800000002',
    source: 'referral',
    interestedCourse: 'Business Analytics',
    preferredLocation: 'London',
    serviceType: 'consultancy',
    status: 'application-submitted',
    assignedCounselor: users.secondCounsellor._id,
  });

  const student2 = await Student.create({
    companyId: company._id,
    branchId: pokharaBranch._id,
    branchName: pokharaBranch.name,
    createdByUser: users.tenantAdmin._id,
    leadId: leads[2]._id,
    fullName: 'Nabin Karki',
    firstName: 'Nabin',
    lastName: 'Karki',
    email: 'nabin.karki@example.com',
    phone: '9800000003',
    mobile: '9800000003',
    source: 'walk-in',
    interestedCourse: 'Master of Information Technology',
    preferredLocation: 'Melbourne',
    serviceType: 'consultancy',
    status: 'document-collection',
    assignedCounselor: users.counsellor._id,
  });

  leads[1].convertedToStudent = true;
  leads[1].studentId = student1._id;
  leads[1].convertedAt = addDays(now, -1);
  await leads[1].save();

  leads[2].convertedToStudent = true;
  leads[2].studentId = student2._id;
  leads[2].convertedAt = addHours(now, -10);
  await leads[2].save();

  const applicant1 = await Applicant.create({
    companyId: company._id,
    studentId: student1._id,
    branchId: kathmanduBranch._id,
    createdByUser: users.tenantAdmin._id,
    universityName: university2.name,
    country: university2.country,
    courseName: 'Business Analytics MSc',
    intake: { month: 'September', year: new Date().getFullYear() + 1 },
    applicationFee: {
      amount: 75,
      currency: 'GBP',
      status: 'paid',
    },
    tuitionFee: {
      amount: 15500,
      currency: 'GBP',
    },
    status: 'submitted',
    stage: 'offer_pending',
    assignedOfficer: users.applicationOfficer._id,
    timeline: [
      {
        stage: 'submitted',
        label: 'Submitted to university',
        notes: 'Demo application submitted for dashboard counters.',
        changedBy: users.applicationOfficer._id,
      },
    ],
  });

  const applicant2 = await Applicant.create({
    companyId: company._id,
    studentId: student2._id,
    branchId: pokharaBranch._id,
    createdByUser: users.tenantAdmin._id,
    universityName: university1.name,
    country: university1.country,
    courseName: 'Master of Information Technology',
    intake: { month: 'July', year: new Date().getFullYear() + 1 },
    applicationFee: {
      amount: 100,
      currency: 'AUD',
      status: 'pending',
    },
    tuitionFee: {
      amount: 23500,
      currency: 'AUD',
    },
    status: 'draft',
    stage: 'document_collection',
    assignedOfficer: users.applicationOfficer._id,
  });

  await Invoice.create({
    companyId: company._id,
    studentId: student1._id,
    applicantId: applicant1._id,
    branchId: kathmanduBranch._id,
    createdByUser: users.tenantAdmin._id,
    invoiceNumber: 'TRUST-DEMO-INV-001',
    items: [{ description: 'Application processing fee', amount: 500 }],
    subTotal: 500,
    tax: { percentage: 0, amount: 0 },
    totalAmount: 500,
    currency: 'USD',
    status: 'paid',
    dueDate: addDays(now, -3),
    paidAt: addDays(now, -2),
    paymentMethod: 'bank_transfer',
  });

  await Invoice.create({
    companyId: company._id,
    studentId: student2._id,
    applicantId: applicant2._id,
    branchId: pokharaBranch._id,
    createdByUser: users.tenantAdmin._id,
    invoiceNumber: 'TRUST-DEMO-INV-002',
    items: [{ description: 'Visa documentation support', amount: 300 }],
    subTotal: 300,
    tax: { percentage: 0, amount: 0 },
    totalAmount: 300,
    currency: 'USD',
    status: 'draft',
    dueDate: addDays(now, 7),
  });

  await Invoice.create({
    companyId: company._id,
    studentId: student2._id,
    applicantId: applicant2._id,
    branchId: pokharaBranch._id,
    createdByUser: users.accountant._id,
    invoiceNumber: 'TRUST-DEMO-INV-003',
    items: [{ description: 'Application document verification', amount: 450 }],
    subTotal: 450,
    tax: { percentage: 0, amount: 0 },
    totalAmount: 450,
    currency: 'USD',
    status: 'partially-paid',
    dueDate: addDays(now, 3),
    paidAmount: 200,
    balanceAmount: 250,
    paymentMethod: 'bank_transfer',
    payments: [
      {
        amount: 200,
        paymentMethod: 'bank_transfer',
        paidAt: addDays(now, -1),
        reference: 'QA-DEMO-200',
        notes: 'Temporary QA/demo installment payment sample.',
        installmentLabel: 'Installment 1',
        recordedBy: users.accountant._id,
      },
    ],
  });

  await Notification.insertMany([
    {
      companyId: company._id,
      branchId: kathmanduBranch._id,
      user: users.tenantAdmin._id,
      type: 'reminder',
      title: 'Follow-up overdue',
      message: 'Aarav Shrestha needs immediate follow-up.',
      entityType: 'lead',
      entityId: leads[0]._id,
      link: '/tenant/follow-ups',
      read: false,
      createdAt: addHours(now, -1),
    },
    {
      companyId: company._id,
      branchId: kathmanduBranch._id,
      user: users.applicationOfficer._id,
      type: 'crm',
      title: 'Application milestone updated',
      message: 'Maya Gurung application was submitted to the university.',
      entityType: 'application',
      entityId: applicant1._id,
      link: '/tenant/applications',
      read: false,
      createdAt: addHours(now, -4),
    },
    {
      companyId: company._id,
      branchId: pokharaBranch._id,
      user: users.accountant._id,
      type: 'billing',
      title: 'Account clearance pending',
      message: 'Nabin Karki still needs finance clearance before application submission.',
      entityType: 'application',
      entityId: applicant2._id,
      link: '/tenant/applications',
      read: false,
      createdAt: addHours(now, -3),
    },
  ]);
};

const createNorthStarDemoData = async ({
  company,
  headOffice,
  users,
}) => {
  const lead = new Lead({
    companyId: company._id,
    branchId: headOffice._id,
    activeBranchId: headOffice._id,
    branchName: headOffice.name,
    createdByUser: users.tenantAdmin._id,
    ownerUserId: users.tenantAdmin._id,
    firstName: 'Riya',
    lastName: 'Thapa',
    email: 'riya.thapa@example.com',
    phone: '9811111111',
    mobile: '9811111111',
    source: 'website',
    sourceType: 'website_form',
    preferredCountries: ['United Kingdom'],
    preferredStudyLevel: 'Bachelor',
    courseLevel: 'Bachelor',
    interestedCourse: 'Nursing',
    budget: 19000,
    status: 'new',
    assignedCounsellor: users.staff._id,
    assignedTo: users.staff._id,
    primaryAssigneeId: users.staff._id,
    assigneeIds: [users.staff._id],
    followUps: [
      {
        scheduledAt: addHours(new Date(), 12),
        scheduledBy: users.tenantAdmin._id,
        type: 'call',
        notes: 'Welcome call for isolation test tenant.',
        status: 'pending',
        counsellorName: users.staff.name,
      },
    ],
  });

  await lead.save();
};

const seedTenant = async (tenantConfig, options = {}) => {
  const workspace = await ensureCompany(tenantConfig);
  await clearCompanyDemoData(workspace.company._id);

  const allBranchIds = workspace.branches.map((branch) => branch._id);

  if (tenantConfig.key === 'trust') {
    const platformSuperAdmin = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'platform.owner@trusteducationdemo.com',
      name: 'Platform Owner',
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
      isHeadOffice: true,
      managerEnabled: true,
    });

    const tenantAdmin = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'tenant.admin@trusteducationdemo.com',
      name: 'Tenant Admin',
      role: 'admin',
      primaryRoleKey: 'head_office_admin',
      isHeadOffice: true,
      managerEnabled: true,
    });

    const counsellor = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.branches.find((branch) => branch.name === 'Kathmandu Branch')?._id || workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'counsellor@trusteducationdemo.com',
      name: 'Demo Counsellor',
      role: 'counsellor',
      primaryRoleKey: 'counsellor',
    });

    const secondCounsellor = await upsertUser({
      companyId: workspace.company._id,
      branchId:
        workspace.branches.find((branch) => branch.name === 'Pokhara Branch')?._id ||
        workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'counsellor.pokhara@trusteducationdemo.com',
      name: 'Pokhara Counsellor',
      role: 'follow_up_team',
      primaryRoleKey: 'follow_up_team',
    });

    const manager = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'manager@trusteducationdemo.com',
      name: 'Branch Manager',
      role: 'manager',
      primaryRoleKey: 'branch_manager',
      managerEnabled: true,
    });

    const applicationOfficer = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'application.officer@trusteducationdemo.com',
      name: 'Application Officer',
      role: 'application_officer',
      primaryRoleKey: 'application_officer',
    });

    const accountant = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.headOffice._id,
      accessibleBranchIds: allBranchIds,
      email: 'accountant@trusteducationdemo.com',
      name: 'Finance Accountant',
      role: 'accountant',
      primaryRoleKey: 'accountant',
    });

    const frontdesk = await upsertUser({
      companyId: workspace.company._id,
      branchId: workspace.headOffice._id,
      accessibleBranchIds: [workspace.headOffice._id],
      email: 'frontdesk@trusteducationdemo.com',
      name: 'Demo Frontdesk',
      role: 'frontdesk',
      primaryRoleKey: 'frontdesk',
    });

    workspace.company.owner = tenantAdmin._id;
    workspace.company.headOfficeBranchId = workspace.headOffice._id;
    await workspace.company.save();

    await createTrustDemoData({
      company: workspace.company,
      headOffice: workspace.headOffice,
      branches: workspace.branches,
      users: {
        platformSuperAdmin,
        tenantAdmin,
        counsellor,
        secondCounsellor,
        manager,
        applicationOfficer,
        accountant,
        frontdesk,
      },
    });

    return {
      company: workspace.company,
      credentials: [
        {
          label: 'Platform Super Admin',
          email: 'platform.owner@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Tenant Admin',
          email: 'tenant.admin@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Staff Counsellor',
          email: 'counsellor@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Pokhara Counsellor',
          email: 'counsellor.pokhara@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Branch Manager',
          email: 'manager@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Application Officer',
          email: 'application.officer@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Accountant',
          email: 'accountant@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'Frontdesk',
          email: 'frontdesk@trusteducationdemo.com',
          password: DEMO_PASSWORD,
        },
      ],
    };
  }

  const tenantAdmin = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.headOffice._id,
    accessibleBranchIds: allBranchIds,
    email: 'tenant.admin@northstaredu-demo.com',
    name: 'North Star Admin',
    role: 'admin',
    primaryRoleKey: 'head_office_admin',
    isHeadOffice: true,
    managerEnabled: true,
  });

  const staff = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.headOffice._id,
    accessibleBranchIds: allBranchIds,
    email: 'staff@northstaredu-demo.com',
    name: 'North Star Counsellor',
    role: 'counsellor',
    primaryRoleKey: 'counsellor',
  });

  const secondCounsellor = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.branches.find((branch) => branch.name === 'Lalitpur Branch')?._id || workspace.headOffice._id,
    accessibleBranchIds: allBranchIds,
    email: 'staff.lalitpur@northstaredu-demo.com',
    name: 'North Star Follow-up',
    role: 'follow_up_team',
    primaryRoleKey: 'follow_up_team',
  });

  const manager = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.headOffice._id,
    accessibleBranchIds: allBranchIds,
    email: 'manager@northstaredu-demo.com',
    name: 'North Star Manager',
    role: 'manager',
    primaryRoleKey: 'branch_manager',
    managerEnabled: true,
  });

  const applicationOfficer = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.headOffice._id,
    accessibleBranchIds: allBranchIds,
    email: 'application.officer@northstaredu-demo.com',
    name: 'North Star Application Officer',
    role: 'application_officer',
    primaryRoleKey: 'application_officer',
  });

  const accountant = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.headOffice._id,
    accessibleBranchIds: allBranchIds,
    email: 'accountant@northstaredu-demo.com',
    name: 'North Star Accountant',
    role: 'accountant',
    primaryRoleKey: 'accountant',
  });

  const frontdesk = await upsertUser({
    companyId: workspace.company._id,
    branchId: workspace.headOffice._id,
    accessibleBranchIds: [workspace.headOffice._id],
    email: 'frontdesk@northstaredu-demo.com',
    name: 'North Star Frontdesk',
    role: 'frontdesk',
    primaryRoleKey: 'frontdesk',
  });

  workspace.company.owner = tenantAdmin._id;
  workspace.company.headOfficeBranchId = workspace.headOffice._id;
  await workspace.company.save();

  await createNorthStarDemoData({
    company: workspace.company,
    headOffice: workspace.headOffice,
    users: {
      tenantAdmin,
      staff,
      secondCounsellor,
      manager,
      applicationOfficer,
      accountant,
      frontdesk,
    },
  });

  return {
    company: workspace.company,
    credentials: options.includeNorthStarCredentials
      ? [
        {
          label: 'North Star Tenant Admin',
          email: 'tenant.admin@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'North Star Counsellor',
          email: 'staff@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'North Star Follow-up',
          email: 'staff.lalitpur@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'North Star Manager',
          email: 'manager@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'North Star Application Officer',
          email: 'application.officer@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'North Star Accountant',
          email: 'accountant@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
        {
          label: 'North Star Frontdesk',
          email: 'frontdesk@northstaredu-demo.com',
          password: DEMO_PASSWORD,
        },
      ]
      : [],
  };
};

async function run() {
  requireMongoUri();
  assertSafeExecution();

  await mongoose.connect(MONGO_URI);

  try {
    const trustSeed = await seedTenant(DEMO_TENANTS[0], {
      includeNorthStarCredentials: false,
    });
    const northStarSeed = await seedTenant(DEMO_TENANTS[1], {
      includeNorthStarCredentials: true,
    });

    console.log('Demo seed completed successfully.');
    console.log('');
    console.log('Demo tenants:');
    console.log(`- ${trustSeed.company.name}`);
    console.log(`- ${northStarSeed.company.name}`);
    console.log('');
    console.log('Credentials:');
    [...trustSeed.credentials, ...northStarSeed.credentials].forEach((credential) => {
      console.log(`- ${credential.label}: ${credential.email} / ${credential.password}`);
    });
    console.log('');
    console.log('Notes:');
    console.log('- Platform users must impersonate a tenant before opening tenant operations.');
    console.log('- Tenant admin and staff accounts are ready for tenant dashboard verification.');
    console.log('- Seed is scoped to temporary QA/demo tenants only and does not wipe unrelated companies.');
    console.log('- Demo data includes overdue, due-today, completed, hot, converted, lost, and finance sample records.');
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(`Demo seed failed: ${error.message}`);
  process.exit(1);
});
