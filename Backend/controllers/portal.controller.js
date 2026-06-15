const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const ejs = require('ejs');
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
const EmailService = require('../utils/EmailService');
const {
  generateUniqueUsername,
  generatePassword,
} = require('../utils/portalCredentials');
const { validatePortalPassword } = require('../utils/passwordPolicy');

const PORTAL_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

const buildResetTokenHash = (token) =>
  crypto.createHash('sha256').update(String(token || '')).digest('hex');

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
      tv: Number(credential.tokenVersion || 0),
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
  // Always validate the agent is still active and has portal access enabled before returning
  // any data. A disabled agent must be unable to use a previously-issued portal token.
  const agent = await Agent.findOne({
    _id: agentId,
    companyId,
    isActive: true,
    portalAccessEnabled: true,
  }).lean();

  if (!agent) {
    return null;
  }

  const [company, students, commissions, leads] = await Promise.all([
    Company.findById(companyId).lean(),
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
    // Accept either { identifier } (username OR email) or the legacy { email }
    // payload so existing portal clients keep working.
    const rawIdentifier = String(req.body.identifier || req.body.email || '').trim();
    const password = String(req.body.password || '');
    if (!rawIdentifier || !password) {
      return sendError(res, 400, 'Username/email and password are required');
    }

    const lookupValue = rawIdentifier.toLowerCase();
    const looksLikeEmail = lookupValue.includes('@');

    const companyFilter = await resolveCompanyFilter(req.body);
    // Intentionally NOT filtering on isActive / disabledAt here — we look up the
    // credential first and branch on its lifecycle state below. Filtering them
    // out would emit a misleading "unknown email" event when a disabled or
    // deactivated account is the actual cause.
    const credentials = await PortalCredential.find({
      subjectType,
      ...companyFilter,
      ...(looksLikeEmail ? { email: lookupValue } : { username: lookupValue }),
    }).select('+passwordHash');

    if (!credentials.length) {
      logPortalFailure({
        event: looksLikeEmail ? 'portal_login_unknown_email' : 'portal_login_unknown_username',
        email: looksLikeEmail ? lookupValue : '',
        companyId: companyFilter.companyId || req.body.companyId || '',
        subjectType,
        req,
      });
      return sendError(res, 401, 'Invalid portal credentials');
    }

    if (credentials.length > 1 && !companyFilter.companyId) {
      logPortalFailure({
        event: 'portal_login_tenant_conflict',
        email: looksLikeEmail ? lookupValue : '',
        subjectType,
        req,
      });
      return sendError(res, 409, 'Multiple tenant matches found. Provide companyId to continue.');
    }

    const credential = credentials[0];

    if (credential.disabledAt || credential.isActive === false) {
      logPortalFailure({
        event: 'portal_login_disabled',
        email: credential.email,
        companyId: credential.companyId,
        subjectType,
        req,
        credentialId: credential._id,
      });
      return sendError(res, 403, 'Portal access has been disabled for this account');
    }

    if (typeof credential.isLocked === 'function' && credential.isLocked()) {
      logPortalFailure({
        event: 'portal_login_locked',
        email: credential.email,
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
        email: credential.email,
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

    // For agents, re-verify the underlying record is still active and portal access is enabled,
    // independent of the PortalCredential lifecycle.
    if (subjectType === 'agent') {
      const liveAgent = await Agent.findOne({
        _id: credential.subjectId,
        companyId: credential.companyId,
        isActive: true,
        portalAccessEnabled: true,
      })
        .select('_id')
        .lean();
      if (!liveAgent) {
        logPortalFailure({
          event: 'portal_login_agent_disabled',
          email: credential.email,
          companyId: credential.companyId,
          subjectType,
          req,
          credentialId: credential._id,
        });
        return sendError(res, 403, 'Portal access has been disabled for this account');
      }
    }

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
      mustChangePassword: Boolean(credential.mustChangePassword),
      username: credential.username || '',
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

const renderPortalCredentialsEmail = async (data) => {
  const templatePath = path.join(__dirname, '..', 'templates', 'portal_credentials_email.ejs');
  if (fs.existsSync(templatePath)) {
    return ejs.renderFile(templatePath, data);
  }
  // Fallback inline template if the .ejs file is missing on disk.
  return ejs.render(
    `<p>Hello <%= recipientName %>,</p>
     <p>Your <%= tenantName %> student portal is ready.</p>
     <p><strong>Username:</strong> <%= username %><br/>
        <strong>Temporary password:</strong> <%= password %></p>
     <p>Sign in here: <a href="<%= loginUrl %>"><%= loginUrl %></a></p>
     <p>Please change your password after the first sign-in.</p>`,
    data
  );
};

const buildPortalLoginUrl = ({ companyId, branding }) => {
  const explicit = String(branding?.portalUrl || '').trim();
  if (explicit) return explicit;

  const base = String(process.env.PORTAL_LOGIN_URL || process.env.FRONTEND_URL || '').trim();
  if (!base) return '/portal/student/login';
  const trimmed = base.replace(/\/+$/, '');
  const url = `${trimmed}/portal/student/login`;
  return companyId ? `${url}?companyId=${companyId}` : url;
};

// Issues a fresh auto-generated username + password for a student, persists it
// on PortalCredential, and emails the student. Returns the plaintext password
// in the response exactly once so the admin can re-share it if email delivery
// later bounces — the password is never recoverable after that.
exports.generateStudentPortalAccess = async (req, res) => {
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

    const targetEmail = normalizeEmail(req.body.email || student.email);
    if (!targetEmail) {
      return sendError(res, 400, 'Student has no email on file; provide one in the request body');
    }

    // Resolve a unique username for this (companyId, subjectType=student) scope.
    const username = await generateUniqueUsername({
      fullName: student.fullName,
      existsFn: async (candidate) =>
        Boolean(
          await PortalCredential.exists({
            companyId: req.companyId,
            subjectType: 'student',
            username: candidate,
          })
        ),
    });

    const password = generatePassword(12);

    // Upsert by (companyId, subjectType, subjectId) so a re-issue overwrites the
    // prior password and username for the same student.
    let credential = await PortalCredential.findOne({
      companyId: req.companyId,
      subjectType: 'student',
      subjectId: student._id,
    }).select('+passwordHash');

    if (!credential) {
      credential = new PortalCredential({
        companyId: req.companyId,
        subjectType: 'student',
        subjectId: student._id,
        email: targetEmail,
        username,
        passwordHash: password,
        mustChangePassword: true,
        createdByUser: req.user?._id || null,
      });
    } else {
      credential.email = targetEmail;
      credential.username = username;
      credential.passwordHash = password;
      credential.mustChangePassword = true;
      credential.isActive = true;
      credential.disabledAt = null;
      credential.disabledByUser = null;
      credential.loginAttempts = 0;
      credential.lockUntil = null;
      // Invalidate any JWT minted before this re-issue.
      credential.tokenVersion = Number(credential.tokenVersion || 0) + 1;
    }

    await credential.save();

    // Best-effort email delivery. Failures do not roll the credential back —
    // the admin still has the plaintext password in the response and can re-
    // send via the same endpoint.
    let emailDelivered = false;
    let emailError = null;
    try {
      const company = await Company.findById(req.companyId).lean();
      const branding = getEffectiveBranding(company);
      const loginUrl = buildPortalLoginUrl({ companyId: req.companyId, branding });
      const html = await renderPortalCredentialsEmail({
        branding,
        tenantName: branding?.name || company?.name || 'Your consultancy',
        recipientName: student.fullName || 'Student',
        username,
        password,
        loginEmail: targetEmail,
        loginUrl,
        supportEmail: company?.contactEmail || '',
      });

      await EmailService.enqueueOrSend({
        to: targetEmail,
        subject: `Your ${branding?.name || 'student'} portal login`,
        html,
        tags: ['portal_credentials'],
        metadata: { studentId: String(student._id), companyId: String(req.companyId) },
      });
      emailDelivered = true;
      credential.credentialsSentAt = new Date();
      await credential.save();
    } catch (deliveryError) {
      emailError = deliveryError?.message || 'Email delivery failed';
    }

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'generate_portal_access',
      resource: 'student_portal',
      resourceId: credential._id,
      targetId: student._id,
      resourceName: student.fullName,
    });

    return sendSuccess(res, 200, 'Student portal credentials generated', {
      credentialId: credential._id,
      username,
      password,
      email: targetEmail,
      emailDelivered,
      emailError,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to generate student portal credentials', error.message);
  }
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

    const credential = await PortalCredential.findById(req.portalAuth.credentialId)
      .select('username mustChangePassword passwordChangedAt')
      .lean();

    return sendSuccess(res, 200, 'Student portal profile retrieved successfully', {
      ...payload,
      mustChangePassword: Boolean(credential?.mustChangePassword),
      username: credential?.username || '',
      passwordChangedAt: credential?.passwordChangedAt || null,
    });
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

// ==================== STUDENT PORTAL LIFECYCLE ====================
const renderResetEmail = async (data) => {
  const templatePath = path.join(
    __dirname,
    '..',
    'templates',
    'portal_password_reset_email.ejs'
  );
  if (fs.existsSync(templatePath)) {
    return ejs.renderFile(templatePath, data);
  }
  return ejs.render(
    `<p>Hello <%= recipientName %>,</p>
     <p>Reset your <%= tenantName %> student portal password using the link below.</p>
     <p><a href="<%= resetUrl %>"><%= resetUrl %></a></p>
     <p>This link expires in <%= expiresInMinutes %> minutes.</p>`,
    data
  );
};

const buildResetUrl = ({ branding, token, companyId }) => {
  const explicit = String(branding?.portalUrl || '').trim();
  const base =
    explicit ||
    String(process.env.PORTAL_LOGIN_URL || process.env.FRONTEND_URL || '').trim();
  const root = base ? base.replace(/\/+$/, '') : '';
  const url = `${root}/portal/student/reset-password`;
  const query = new URLSearchParams({ token });
  if (companyId) query.set('companyId', String(companyId));
  return `${url}?${query.toString()}`;
};

// Authenticated student rotates their own password. Requires the current
// password to defend against session-hijack misuse, validates strength, and
// clears mustChangePassword so the banner goes away.
exports.changeStudentPortalPassword = async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!currentPassword || !newPassword) {
      return sendError(res, 400, 'currentPassword and newPassword are required');
    }

    const policy = validatePortalPassword(newPassword);
    if (!policy.valid) {
      return sendError(res, 400, policy.message);
    }

    if (currentPassword === newPassword) {
      return sendError(res, 400, 'New password must be different from the current password');
    }

    const credential = await PortalCredential.findOne({
      _id: req.portalAuth.credentialId,
      companyId: req.portalAuth.companyId,
      subjectType: 'student',
    }).select('+passwordHash');

    if (!credential || credential.disabledAt) {
      return sendError(res, 401, 'Portal credential not found or disabled');
    }

    const matches = await credential.comparePassword(currentPassword);
    if (!matches) {
      logSecurityEvent('portal_change_password_invalid_current', {
        credentialId: String(credential._id),
        companyId: String(credential.companyId),
        ip: req.ip,
      });
      return sendError(res, 401, 'Current password is incorrect');
    }

    credential.passwordHash = newPassword;
    credential.mustChangePassword = false;
    credential.passwordChangedAt = new Date();
    credential.passwordResetTokenHash = null;
    credential.passwordResetExpiresAt = null;
    credential.loginAttempts = 0;
    credential.lockUntil = null;
    credential.tokenVersion = Number(credential.tokenVersion || 0) + 1;
    await credential.save();

    // Issue a fresh token so the current session survives the rotation; older
    // tokens minted against the prior version are now rejected by protectPortal.
    const portalToken = buildPortalToken(credential);
    setPortalSessionCookie(res, portalToken, credential.subjectType);

    await AuditLog.logAction({
      companyId: credential.companyId,
      userId: credential.subjectId,
      userName: credential.email,
      userEmail: credential.email,
      userRole: 'student_portal',
      action: 'change_portal_password',
      resource: 'student_portal',
      resourceId: credential._id,
      targetId: credential.subjectId,
    });

    return sendSuccess(res, 200, 'Password updated successfully', {
      token: portalToken,
    });
  } catch (error) {
    return sendError(res, 400, 'Failed to change portal password', error.message);
  }
};

// Public forgot-password handler. Always returns a generic 200 to avoid
// leaking which usernames / emails exist in the system. The reset link is
// only sent when a real, active, non-disabled credential matches.
exports.requestStudentPortalReset = async (req, res) => {
  try {
    const rawIdentifier = String(req.body?.identifier || req.body?.email || '').trim();
    if (!rawIdentifier) {
      return sendError(res, 400, 'Username or email is required');
    }

    const lookupValue = rawIdentifier.toLowerCase();
    const looksLikeEmail = lookupValue.includes('@');
    const companyFilter = await resolveCompanyFilter(req.body);

    const credential = await PortalCredential.findOne({
      subjectType: 'student',
      isActive: true,
      disabledAt: null,
      ...companyFilter,
      ...(looksLikeEmail ? { email: lookupValue } : { username: lookupValue }),
    });

    // Generic success regardless of match. We do the work only on hit.
    const genericMessage = 'If that account exists, a reset link has been sent.';

    if (!credential) {
      logSecurityEvent('portal_reset_unknown_identifier', {
        looksLikeEmail,
        companyId: companyFilter.companyId || '',
        ip: req.ip,
      });
      return sendSuccess(res, 200, genericMessage);
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    credential.passwordResetTokenHash = buildResetTokenHash(rawToken);
    credential.passwordResetExpiresAt = new Date(Date.now() + PORTAL_RESET_TOKEN_TTL_MS);
    await credential.save();

    try {
      const company = await Company.findById(credential.companyId).lean();
      const branding = getEffectiveBranding(company);
      const student = await Student.findById(credential.subjectId)
        .select('fullName')
        .lean();
      const html = await renderResetEmail({
        branding,
        tenantName: branding?.name || company?.name || 'Your consultancy',
        recipientName: student?.fullName || 'Student',
        resetUrl: buildResetUrl({
          branding,
          token: rawToken,
          companyId: credential.companyId,
        }),
        expiresInMinutes: Math.round(PORTAL_RESET_TOKEN_TTL_MS / 60000),
      });

      await EmailService.enqueueOrSend({
        to: credential.email,
        subject: `Reset your ${branding?.name || 'student'} portal password`,
        html,
        tags: ['portal_password_reset'],
        metadata: {
          credentialId: String(credential._id),
          companyId: String(credential.companyId),
        },
      });
    } catch (deliveryError) {
      logSecurityEvent('portal_reset_email_failed', {
        credentialId: String(credential._id),
        error: deliveryError?.message || 'send failed',
      });
      // Do not leak the failure; the user still sees the generic message.
    }

    return sendSuccess(res, 200, genericMessage);
  } catch (error) {
    return sendError(res, 500, 'Failed to process password reset request', error.message);
  }
};

// Public reset completion handler. Consumes the one-time token and sets the new
// password. The token is invalidated on use.
exports.resetStudentPortalPassword = async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || req.body?.password || '');

    if (!token || !newPassword) {
      return sendError(res, 400, 'token and newPassword are required');
    }

    const policy = validatePortalPassword(newPassword);
    if (!policy.valid) {
      return sendError(res, 400, policy.message);
    }

    const tokenHash = buildResetTokenHash(token);
    const credential = await PortalCredential.findOne({
      subjectType: 'student',
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true,
      disabledAt: null,
    }).select('+passwordHash +passwordResetTokenHash +passwordResetExpiresAt');

    if (!credential) {
      return sendError(res, 400, 'The reset link is invalid or has expired');
    }

    credential.passwordHash = newPassword;
    credential.mustChangePassword = false;
    credential.passwordChangedAt = new Date();
    credential.passwordResetTokenHash = null;
    credential.passwordResetExpiresAt = null;
    credential.loginAttempts = 0;
    credential.lockUntil = null;
    credential.tokenVersion = Number(credential.tokenVersion || 0) + 1;
    await credential.save();

    clearPortalSessionCookie(res, 'student');

    await AuditLog.logAction({
      companyId: credential.companyId,
      userId: credential.subjectId,
      userName: credential.email,
      userEmail: credential.email,
      userRole: 'student_portal',
      action: 'reset_portal_password',
      resource: 'student_portal',
      resourceId: credential._id,
      targetId: credential.subjectId,
    });

    return sendSuccess(res, 200, 'Password reset successful');
  } catch (error) {
    return sendError(res, 500, 'Failed to reset password', error.message);
  }
};

// Admin view: returns the current portal-access state for a student so the
// admin UI can show username, last login, sent date, and disabled status
// without ever exposing the password hash or reset token.
exports.getStudentPortalAccess = async (req, res) => {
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

    const credential = await PortalCredential.findOne({
      companyId: req.companyId,
      subjectType: 'student',
      subjectId: student._id,
    }).lean();

    if (!credential) {
      return sendSuccess(res, 200, 'Student has no portal access yet', {
        hasAccess: false,
      });
    }

    return sendSuccess(res, 200, 'Student portal access retrieved', {
      hasAccess: true,
      credentialId: credential._id,
      username: credential.username || '',
      email: credential.email,
      isActive: credential.isActive,
      isDisabled: Boolean(credential.disabledAt),
      isLocked: Boolean(credential.lockUntil && new Date(credential.lockUntil) > new Date()),
      mustChangePassword: Boolean(credential.mustChangePassword),
      lastLoginAt: credential.lastLoginAt,
      credentialsSentAt: credential.credentialsSentAt,
      passwordChangedAt: credential.passwordChangedAt,
      disabledAt: credential.disabledAt,
      createdAt: credential.createdAt,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to load student portal access', error.message);
  }
};

// Admin disable / re-enable. Disabling does NOT delete the credential — it
// flips disabledAt so login is rejected and the audit trail is preserved.
// Pass { enabled: true } to restore access.
exports.setStudentPortalAccessEnabled = async (req, res) => {
  try {
    const desiredEnabled = req.body?.enabled !== false;

    const credential = await PortalCredential.findOne({
      companyId: req.companyId,
      subjectType: 'student',
      subjectId: req.params.id,
    });

    if (!credential) {
      return sendError(res, 404, 'No portal credential exists for this student');
    }

    if (desiredEnabled) {
      credential.disabledAt = null;
      credential.disabledByUser = null;
      credential.isActive = true;
      credential.loginAttempts = 0;
      credential.lockUntil = null;
    } else {
      credential.disabledAt = new Date();
      credential.disabledByUser = req.user?._id || null;
      credential.isActive = false;
      credential.passwordResetTokenHash = null;
      credential.passwordResetExpiresAt = null;
      // Bumping the version on disable terminates any live portal sessions on
      // the next request. Re-enable does NOT bump because the admin may want
      // existing tokens (which are still inside their 7-day TTL) to keep
      // working — they'll fail naturally on TTL expiry.
      credential.tokenVersion = Number(credential.tokenVersion || 0) + 1;
    }
    await credential.save();

    await AuditLog.logAction({
      companyId: req.companyId,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: desiredEnabled ? 'enable_portal_access' : 'disable_portal_access',
      resource: 'student_portal',
      resourceId: credential._id,
      targetId: credential.subjectId,
    });

    return sendSuccess(
      res,
      200,
      desiredEnabled ? 'Portal access restored' : 'Portal access disabled',
      {
        credentialId: credential._id,
        isDisabled: Boolean(credential.disabledAt),
        isActive: credential.isActive,
      }
    );
  } catch (error) {
    return sendError(res, 400, 'Failed to update portal access state', error.message);
  }
};
