const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const PortalCredential = require('../models/PortalCredential');
const Student = require('../models/Student');
const Agent = require('../models/Agent');
const Applicant = require('../models/Applicant');
const Lead = require('../models/Lead');
const Commission = require('../models/Commission');
const Company = require('../models/Company');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { getEffectiveBranding } = require('../utils/branding');
const {
  clearPortalSessionCookie,
  setPortalSessionCookie,
} = require('../src/modules/auth/auth.cookie');
const { logSecurityEvent } = require('../utils/securityLog');

const JWT_SECRET = process.env.JWT_SECRET;
const LOCKED_PORTAL_MESSAGE =
  'Too many failed portal login attempts. Please try again later.';

const splitName = (value = '') => {
  const parts = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return {
    name: parts.join(' ') || 'Referral Lead',
    firstName: parts[0] || 'Referral',
    lastName: parts.slice(1).join(' '),
  };
};

const buildPortalToken = (credential) =>
  jwt.sign(
    {
      portal: true,
      credentialId: String(credential._id),
      subjectType: credential.subjectType,
      subjectId: String(credential.subjectId),
      companyId: String(credential.companyId),
      email: credential.email,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const logPortalFailure = ({
  event,
  email,
  companyId,
  subjectType,
  req,
  credentialId = null,
  lockUntil = null,
}) => {
  logSecurityEvent(event, {
    email,
    companyId,
    subjectType,
    credentialId: credentialId ? String(credentialId) : '',
    ip: req.ip,
    path: req.originalUrl || req.url,
    userAgent: req.get('user-agent') || '',
    lockUntil: lockUntil ? new Date(lockUntil).toISOString() : null,
  });
};

const resolveCompanyFilter = async ({ companyId, companyName }) => {
  if (companyId && mongoose.Types.ObjectId.isValid(String(companyId))) {
    return { companyId: new mongoose.Types.ObjectId(String(companyId)) };
  }

  if (companyName) {
    const company = await Company.findOne({
      name: { $regex: `^${String(companyName).trim()}$`, $options: 'i' },
      isActive: true,
    })
      .select('_id')
      .lean();

    if (company?._id) {
      return { companyId: company._id };
    }
  }

  return {};
};

const upsertPortalCredential = async ({
  companyId,
  subjectType,
  subjectId,
  email,
  password,
  createdByUser = null,
}) => {
  const normalizedEmail = normalizeEmail(email);
  let credential = await PortalCredential.findOne({
    companyId,
    subjectType,
    subjectId,
  }).select('+passwordHash');

  if (!credential) {
    credential = new PortalCredential({
      companyId,
      subjectType,
      subjectId,
      email: normalizedEmail,
      passwordHash: password,
      createdByUser,
    });
  } else {
    credential.email = normalizedEmail;
    credential.passwordHash = password;
    credential.isActive = true;
  }

  await credential.save();
  return credential;
};

const buildStudentPortalPayload = async ({ companyId, studentId }) => {
  const [company, student, applicants] = await Promise.all([
    Company.findById(companyId).lean(),
    Student.findOne({ _id: studentId, companyId }).lean(),
    Applicant.find({ companyId, studentId }).sort({ updatedAt: -1 }).lean(),
  ]);

  if (!student) {
    return null;
  }

  const documents = [
    ...(student.documents || []).map((document) => ({
      source: 'student',
      name: document.name,
      url: document.url || '',
      status: document.status || 'pending',
      uploadedAt: document.uploadedAt || null,
    })),
    ...applicants.flatMap((applicant) =>
      (applicant.documents || []).map((document) => ({
        source: 'application',
        applicationId: applicant._id,
        applicationStatus: applicant.status,
        name: document.name,
        url: document.url || '',
        status: document.status || 'pending',
        uploadedAt: document.uploadedAt || applicant.updatedAt || null,
      }))
    ),
  ];

  const updates = applicants
    .flatMap((applicant) => [
      ...(applicant.timeline || []).map((event) => ({
        type: 'timeline',
        applicationId: applicant._id,
        date: event.changedAt || applicant.updatedAt,
        label: event.label || event.stage,
        details: event.notes || '',
      })),
      ...(applicant.notes || []).map((note) => ({
        type: 'note',
        applicationId: applicant._id,
        date: note.createdAt || applicant.updatedAt,
        label: 'Officer note',
        details: note.content || '',
      })),
    ])
    .sort((left, right) => new Date(right.date || 0) - new Date(left.date || 0));

  return {
    branding: getEffectiveBranding(company),
    student,
    applications: applicants,
    documents,
    messages: updates.slice(0, 10),
    updates,
  };
};

const buildAgentPortalPayload = async ({ companyId, agentId }) => {
  const [company, agent, students, commissions, leads] = await Promise.all([
    Company.findById(companyId).lean(),
    Agent.findOne({ _id: agentId, companyId }).lean(),
    Student.find({ companyId, agentId }).sort({ updatedAt: -1 }).limit(25).lean(),
    Commission.find({ companyId, agentId }).sort({ createdAt: -1 }).limit(25).lean(),
    Lead.find({
      companyId,
      $or: [
        { createdByAgentId: agentId },
        { sourceType: 'agent_portal', 'sourceMeta.agentId': String(agentId) },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);

  if (!agent) {
    return null;
  }

  const commissionSummary = commissions.reduce(
    (summary, commission) => {
      summary.total += Number(commission.amount || 0);
      summary[commission.status] = Number(summary[commission.status] || 0) + Number(commission.amount || 0);
      return summary;
    },
    { total: 0, pending: 0, approved: 0, paid: 0, cancelled: 0 }
  );

  return {
    branding: getEffectiveBranding(company),
    agent,
    students,
    commissions,
    commissionSummary,
    leads,
  };
};

const loginSubject = async (subjectType, req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    if (!email || !password) {
      return sendError(res, 400, 'Email and password are required');
    }

    const companyFilter = await resolveCompanyFilter(req.body);
    const credentials = await PortalCredential.find({
      subjectType,
      email,
      isActive: true,
      ...companyFilter,
    }).select('+passwordHash');

    if (!credentials.length) {
      logPortalFailure({
        event: 'portal_login_unknown_email',
        email,
        companyId: companyFilter.companyId || req.body.companyId || '',
        subjectType,
        req,
      });
      return sendError(res, 401, 'Invalid portal credentials');
    }

    if (credentials.length > 1 && !companyFilter.companyId) {
      logPortalFailure({
        event: 'portal_login_tenant_conflict',
        email,
        subjectType,
        req,
      });
      return sendError(res, 409, 'Multiple tenant matches found. Provide companyId to continue.');
    }

    const credential = credentials[0];
    if (typeof credential.isLocked === 'function' && credential.isLocked()) {
      logPortalFailure({
        event: 'portal_login_locked',
        email,
        companyId: credential.companyId,
        subjectType,
        req,
        credentialId: credential._id,
        lockUntil: credential.lockUntil,
      });
      return sendError(res, 429, LOCKED_PORTAL_MESSAGE);
    }

    const matches = await credential.comparePassword(password);
    if (!matches) {
      if (typeof credential.incLoginAttempts === 'function') {
        await credential.incLoginAttempts();
      }

      logPortalFailure({
        event: credential.isLocked()
          ? 'portal_login_locked_after_failure'
          : 'portal_login_invalid_password',
        email,
        companyId: credential.companyId,
        subjectType,
        req,
        credentialId: credential._id,
        lockUntil: credential.lockUntil,
      });

      return sendError(
        res,
        credential.isLocked() ? 429 : 401,
        credential.isLocked() ? LOCKED_PORTAL_MESSAGE : 'Invalid portal credentials'
      );
    }

    if (typeof credential.resetLoginAttempts === 'function') {
      await credential.resetLoginAttempts();
    }

    credential.lastLoginIp = req.ip || '';
    await credential.save();

    const payload =
      subjectType === 'student'
        ? await buildStudentPortalPayload({
          companyId: credential.companyId,
          studentId: credential.subjectId,
        })
        : await buildAgentPortalPayload({
          companyId: credential.companyId,
          agentId: credential.subjectId,
        });

    if (!payload) {
      return sendError(res, 404, `${subjectType} record not found for this portal credential`);
    }

    const portalToken = buildPortalToken(credential);
    setPortalSessionCookie(res, portalToken, subjectType);

    return sendSuccess(res, 200, 'Portal login successful', {
      token: portalToken,
      portalType: subjectType,
      ...payload,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to login to portal', error.message);
  }
};

exports.studentLogin = async (req, res) => loginSubject('student', req, res);
exports.agentLogin = async (req, res) => loginSubject('agent', req, res);
exports.studentLogout = async (req, res) => {
  clearPortalSessionCookie(res, 'student');
  return sendSuccess(res, 200, 'Student portal logout successful');
};
exports.agentLogout = async (req, res) => {
  clearPortalSessionCookie(res, 'agent');
  return sendSuccess(res, 200, 'Agent portal logout successful');
};

exports.createStudentPortalAccess = async (req, res) => {
  try {
    const student = await Student.findOne({
      _id: req.params.id,
      companyId: req.companyId,
      deletedAt: null,
    })
      .select('_id fullName email')
      .lean();

    if (!student) {
      return sendError(res, 404, 'Student not found');
    }

    const email = normalizeEmail(req.body.email || student.email);
    const password = String(req.body.password || '').trim();
    if (!email || !password) {
      return sendError(res, 400, 'email and password are required');
    }

    const credential = await upsertPortalCredential({
      companyId: req.companyId,
      subjectType: 'student',
      subjectId: student._id,
      email,
      password,
      createdByUser: req.user?._id || null,
    });

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'grant_portal_access',
      resource: 'student_portal',
      resourceId: credential._id,
      targetId: student._id,
      resourceName: student.fullName,
    });

    return sendSuccess(res, 200, 'Student portal access configured successfully', {
      credentialId: credential._id,
      email: credential.email,
      subjectType: credential.subjectType,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to configure student portal access', error.message);
  }
};

exports.createAgentPortalAccess = async (req, res) => {
  try {
    const agent = await Agent.findOne({
      _id: req.params.id,
      companyId: req.companyId,
      isActive: true,
    })
      .select('_id name email portalAccessEnabled')
      .lean();

    if (!agent) {
      return sendError(res, 404, 'Agent not found');
    }

    const email = normalizeEmail(req.body.email || agent.email);
    const password = String(req.body.password || '').trim();
    if (!email || !password) {
      return sendError(res, 400, 'email and password are required');
    }

    const credential = await upsertPortalCredential({
      companyId: req.companyId,
      subjectType: 'agent',
      subjectId: agent._id,
      email,
      password,
      createdByUser: req.user?._id || null,
    });

    await Agent.updateOne({ _id: agent._id, companyId: req.companyId }, { portalAccessEnabled: true });

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'grant_portal_access',
      resource: 'agent_portal',
      resourceId: credential._id,
      targetId: agent._id,
      resourceName: agent.name,
    });

    return sendSuccess(res, 200, 'Agent portal access configured successfully', {
      credentialId: credential._id,
      email: credential.email,
      subjectType: credential.subjectType,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to configure agent portal access', error.message);
  }
};

exports.getStudentPortalProfile = async (req, res) => {
  try {
    const payload = await buildStudentPortalPayload({
      companyId: req.portalAuth.companyId,
      studentId: req.portalAuth.subjectId,
    });

    if (!payload) {
      return sendError(res, 404, 'Student portal profile not found');
    }

    return sendSuccess(res, 200, 'Student portal profile retrieved successfully', payload);
  } catch (error) {
    return sendError(res, 500, 'Failed to load student portal profile', error.message);
  }
};

exports.getAgentPortalProfile = async (req, res) => {
  try {
    const payload = await buildAgentPortalPayload({
      companyId: req.portalAuth.companyId,
      agentId: req.portalAuth.subjectId,
    });

    if (!payload) {
      return sendError(res, 404, 'Agent portal profile not found');
    }

    return sendSuccess(res, 200, 'Agent portal profile retrieved successfully', payload);
  } catch (error) {
    return sendError(res, 500, 'Failed to load agent portal profile', error.message);
  }
};

exports.createAgentLeadReferral = async (req, res) => {
  try {
    const agent = await Agent.findOne({
      _id: req.portalAuth.subjectId,
      companyId: req.portalAuth.companyId,
      isActive: true,
    })
      .select('_id name email userId branchId')
      .lean();

    if (!agent) {
      return sendError(res, 404, 'Agent not found');
    }

    const name = String(req.body.name || '').trim();
    const phone = String(req.body.phone || req.body.mobile || '').trim();
    if (!name || !phone) {
      return sendError(res, 400, 'name and phone are required');
    }

    const duplicateLead = await Lead.findOne({
      companyId: req.portalAuth.companyId,
      deletedAt: null,
      $or: [
        { phone },
        { mobile: phone },
        ...(req.body.email ? [{ email: normalizeEmail(req.body.email) }] : []),
      ],
    })
      .select('_id name phone email')
      .lean();

    if (duplicateLead) {
      return sendError(res, 409, 'A matching lead already exists for this tenant', duplicateLead);
    }

    const nameParts = splitName(name);
    const lead = await Lead.create({
      ...nameParts,
      companyId: req.portalAuth.companyId,
      branchId: agent.branchId || null,
      activeBranchId: agent.branchId || null,
      branchName: req.body.branchName || '',
      createdByAgentId: agent._id,
      ownerUserId: null,
      email: req.body.email ? normalizeEmail(req.body.email) : undefined,
      phone,
      mobile: phone,
      source: 'referral',
      sourceType: 'agent_portal',
      sourceMeta: {
        agentId: String(agent._id),
        agentName: agent.name,
      },
      preferredCountries: Array.isArray(req.body.preferredCountries)
        ? req.body.preferredCountries
        : String(req.body.preferredCountries || '')
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      interestedCourse: String(req.body.interestedCourse || '').trim(),
      preferredLocation: String(req.body.preferredLocation || '').trim(),
      notes: req.body.notes
        ? [
          {
            content: String(req.body.notes).trim(),
            createdBy: agent.userId || null,
            createdAt: new Date(),
          },
        ]
        : [],
      serviceType: req.body.serviceType === 'test_prep' ? 'test_prep' : 'consultancy',
      entityType: req.body.serviceType === 'test_prep' ? 'student' : 'client',
      status: 'new',
      pipelineStage: 'new',
      stage: 1,
    });

    if (agent.userId) {
      await AuditLog.logAction({
        companyId: req.portalAuth.companyId,
        branchId: agent.branchId || null,
        userId: agent.userId,
        userName: agent.name,
        userEmail: agent.email || '',
        userRole: 'agent',
        action: 'create',
        resource: 'lead',
        resourceId: lead._id,
        resourceName: lead.name,
      });
    }

    return sendSuccess(res, 201, 'Lead referral submitted successfully', lead);
  } catch (error) {
    return sendError(res, 400, 'Failed to submit agent referral', error.message);
  }
};
