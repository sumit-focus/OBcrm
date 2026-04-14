const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Company = require('../models/Company');
const Branch = require('../models/Branch');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { serializeAuthUser, serializeCompactUser } = require('../src/modules/auth/auth.presenter');
const { normalizeRoleKey } = require('../constants/rbac');
const {
  clearAuthSessionCookie,
  setAuthSessionCookie,
} = require('../src/modules/auth/auth.cookie');
const {
  getWorkspaceRedirectPath,
  isPlatformOwnerRole,
  isPlatformWorkspaceRole,
} = require('../utils/workspaceRoles');

const {
  ensureCompanySaaSSetup,
  getDefaultRoleKey,
} = require('../services/tenantProvisioning.service');
const { getEffectiveSubscription } = require('../services/subscription.service');
const {
  acceptTenantAdminInvite,
  buildTenantLoginUrl,
  getInviteValidationPayload,
} = require('../services/tenantAdminInvite.service');
const { logSecurityEvent } = require('../utils/securityLog');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is not set!');
  process.exit(1);
}
const TOKEN_EXPIRES = '7d';
const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const LOCKED_AUTH_MESSAGE =
  'Too many failed login attempts. Please try again later.';
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

const buildPasswordResetTokenHash = (token) =>
  crypto.createHash('sha256').update(String(token || '')).digest('hex');

const buildPasswordResetResponse = ({ token, frontendBaseUrl }) => ({
  resetToken: token,
  resetUrl: `${frontendBaseUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}`,
  expiresInMinutes: Math.round(PASSWORD_RESET_TOKEN_TTL_MS / (60 * 1000)),
});

const getResolvedRoleKey = (user = null) =>
  normalizeRoleKey(user?.primaryRoleKey || user?.role || '');

const dedupeUsersById = (users = []) => {
  const seenIds = new Set();
  return users.filter((user) => {
    const key = String(user?._id || '');
    if (!key || seenIds.has(key)) {
      return false;
    }
    seenIds.add(key);
    return true;
  });
};

const resolveLoginCandidate = ({ matchedUsers = [], companyId = '' }) => {
  if (!matchedUsers.length) {
    return {
      user: null,
      conflictMessage: '',
    };
  }

  const platformOwners = matchedUsers.filter((candidate) =>
    isPlatformOwnerRole(candidate.primaryRoleKey, candidate.role)
  );

  if (platformOwners.length === 1) {
    return {
      user: platformOwners[0],
      conflictMessage: '',
    };
  }

  if (companyId || matchedUsers.length === 1) {
    return {
      user: matchedUsers[0],
      conflictMessage: '',
    };
  }

  return {
    user: null,
    conflictMessage:
      'Multiple tenant accounts use this email. Reopen your tenant invite link or use the tenant-specific login link.',
  };
};

const normalizeDateOrNull = (value) => {
  if (!value) {
    return null;
  }

  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const looksLikeBcryptHash = (value = '') =>
  BCRYPT_HASH_PATTERN.test(String(value || '').trim());

const verifyAndUpgradePasswordIfNeeded = async (user, plainPassword) => {
  const storedPassword = String(user?.password || '');

  if (!storedPassword) {
    return {
      matches: false,
      migratedLegacyPassword: false,
    };
  }

  if (looksLikeBcryptHash(storedPassword)) {
    return {
      matches: await bcrypt.compare(plainPassword, storedPassword),
      migratedLegacyPassword: false,
    };
  }

  if (storedPassword !== plainPassword) {
    return {
      matches: false,
      migratedLegacyPassword: false,
    };
  }

  user.password = plainPassword;
  user.markModified('password');
  await user.save();

  return {
    matches: true,
    migratedLegacyPassword: true,
  };
};

const logAuthFailure = ({
  event,
  email,
  companyId,
  req,
  userId = null,
  lockUntil = null,
}) => {
  logSecurityEvent(event, {
    email,
    companyId,
    userId: userId ? String(userId) : '',
    ip: req.ip,
    path: req.originalUrl || req.url,
    userAgent: req.get('user-agent') || '',
    lockUntil: normalizeDateOrNull(lockUntil)?.toISOString() || null,
  });
};

// ==================== COMPANY REGISTRATION ====================
exports.registerCompany = async (req, res) => {
  try {
    const { companyName, email, password, name, country } = req.body;

    if (!companyName || !email || !password || !name) {
      return sendError(res, 400, 'companyName, email, password, and name are required');
    }

    // Check if company already exists
    const existingCompany = await Company.findOne({ email });
    if (existingCompany) {
      return sendError(res, 409, 'Company with this email already exists');
    }

    // Check if user email is globally unique
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return sendError(res, 409, 'Email already in use');
    }

    // Generate a unique companyId
    const companyIdStr = 'COMP_' + Math.random().toString(36).substring(2, 15).toUpperCase();

    // Create new company normally now that owner is optional
    const companyDoc = {
      companyId: companyIdStr,
      name: companyName,
      email,
      country: country || 'US',
      subscription: {
        plan: 'free',
        status: 'trial',
        features: ['students_crm'],
      },
      limits: {
        maxUsers: 5,
        maxStudents: 100,
        maxCounselors: 3,
      },
      isActive: true,
      createdAt: new Date(),
    };

    const companyModel = new Company(companyDoc);

    const company = await companyModel.save();

    await ensureCompanySaaSSetup(company._id);
    const headOfficeBranch = await Branch.findOne({ companyId: company._id, isHeadOffice: true });

    const user = new User({
      companyId: company._id,
      branchId: headOfficeBranch?._id,
      name,
      email,
      password,
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      isHeadOffice: true,
      managerEnabled: true,
      isActive: true,
    });

    await user.save();
    await Company.findByIdAndUpdate(company._id, {
      owner: user._id,
      headOfficeBranchId: headOfficeBranch?._id,
    });

    // Generate JWT
    const token = jwt.sign(
      { userId: user._id, companyId: company._id, role: user.role },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRES }
    );

    const serializedUser = await serializeAuthUser(user, company);
    setAuthSessionCookie(res, token);

    sendSuccess(res, 201, 'Company registered successfully', {
      token,
      company: { id: company._id, name: company.name },
      user: serializedUser,
    });
  } catch (error) {
    console.error(error);
    if (error.code === 11000) {
      return sendError(res, 409, 'Email already in use', error.message);
    }
    sendError(res, 500, 'Failed to register company', error.message);
  }
};

// ==================== USER REGISTRATION (BY ADMIN) ====================
exports.register = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      branchId,
      companyId: bodyCompanyId,
      supervisor,
      permissionBundleIds,
      primaryRoleKey,
      isHeadOffice,
      managerEnabled,
    } = req.body;
    const companyId = req.companyId || bodyCompanyId;

    if (!name || !email || !password) {
      return sendError(res, 400, 'name, email, and password are required');
    }

    if (!companyId) {
      return sendError(res, 401, 'Company context missing - unauthorized');
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return sendError(res, 404, 'Company not found');
    }

    const existingUser = await User.findOne({ companyId, email });
    if (existingUser) {
      return sendError(res, 409, 'User with this email already exists in your company');
    }

    await ensureCompanySaaSSetup(companyId);
    const normalizedRole = role ? role.toLowerCase() : 'frontdesk';
    const resolvedRoleKey = getDefaultRoleKey(primaryRoleKey || normalizedRole);

    const user = new User({
      companyId,
      branchId: branchId || req.user?.branchId || company.headOfficeBranchId,
      name,
      email,
      password,
      role: normalizedRole,
      primaryRoleKey: resolvedRoleKey,
      supervisor: supervisor || undefined,
      reportsTo: supervisor || undefined,
      permissionBundleIds: Array.isArray(permissionBundleIds) ? permissionBundleIds : [],
      isHeadOffice: Boolean(isHeadOffice),
      managerEnabled: Boolean(managerEnabled),
      invitedBy: req.user?._id,
      isActive: true,
    });
    await user.save();

    const serializedUser = await serializeAuthUser(user, company);

    sendSuccess(res, 201, 'User created successfully', {
      user: serializedUser,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, 'Email already in use', error.message);
    }
    sendError(res, 500, 'Failed to create user', error.message);
  }
};

// ==================== LOGIN ====================
exports.login = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const companyId = String(req.body?.companyId || '').trim();
    if (!email || !password) {
      return sendError(res, 400, 'Email and password are required');
    }

    const lookupQuery = {
      email,
      ...(mongoose.Types.ObjectId.isValid(companyId) ? { companyId } : {}),
    };
    let matchedUsers = await User.find(lookupQuery).select('+password');

    if (mongoose.Types.ObjectId.isValid(companyId)) {
      const platformOwnerMatches = await User.find({
        email,
        $or: [{ primaryRoleKey: 'super_admin' }, { role: 'super_admin' }],
      }).select('+password');
      matchedUsers = dedupeUsersById([...matchedUsers, ...platformOwnerMatches]);
    }

    if (!matchedUsers.length) {
      logAuthFailure({
        event: 'staff_login_unknown_email',
        email,
        companyId,
        req,
      });
      return sendError(res, 401, 'Invalid credentials');
    }

    const { user, conflictMessage } = resolveLoginCandidate({
      matchedUsers,
      companyId,
    });

    if (!user) {
      logAuthFailure({
        event: 'staff_login_tenant_conflict',
        email,
        companyId,
        req,
      });
      return sendError(res, 409, conflictMessage);
    }

    if (typeof user.isLocked === 'function' && user.isLocked()) {
      logAuthFailure({
        event: 'staff_login_locked',
        email,
        companyId,
        req,
        userId: user._id,
        lockUntil: user.lockUntil,
      });
      return sendError(res, 429, LOCKED_AUTH_MESSAGE);
    }

    const passwordVerification = await verifyAndUpgradePasswordIfNeeded(user, password);
    if (!passwordVerification.matches) {
      if (typeof user.incLoginAttempts === 'function') {
        await user.incLoginAttempts();
      }

      logAuthFailure({
        event: user.isLocked() ? 'staff_login_locked_after_failure' : 'staff_login_invalid_password',
        email,
        companyId,
        req,
        userId: user._id,
        lockUntil: user.lockUntil,
      });

      return sendError(
        res,
        user.isLocked() ? 429 : 401,
        user.isLocked() ? LOCKED_AUTH_MESSAGE : 'Invalid credentials'
      );
    }

    if (passwordVerification.migratedLegacyPassword) {
      logSecurityEvent('staff_login_legacy_password_migrated', {
        email,
        companyId: user.companyId ? String(user.companyId) : '',
        userId: String(user._id),
        ip: req.ip,
        path: req.originalUrl || req.url,
        userAgent: req.get('user-agent') || '',
      });
    }

    const roleKey = getResolvedRoleKey(user);
    const isPlatformWorkspaceUser = isPlatformWorkspaceRole(roleKey);
    const company = user.companyId ? await Company.findById(user.companyId) : null;
    if (!company && !isPlatformWorkspaceUser) {
      logAuthFailure({
        event: 'staff_login_missing_company',
        email,
        companyId,
        req,
        userId: user._id,
      });
      return sendError(res, 401, 'Company is inactive');
    }

    if (company && !company.isActive && !isPlatformWorkspaceUser) {
      logAuthFailure({
        event: 'staff_login_inactive_company',
        email,
        companyId: company._id,
        req,
        userId: user._id,
      });
      return sendError(res, 401, 'Company is inactive');
    }

    if (!user.isActive) {
      logAuthFailure({
        event: 'staff_login_inactive_user',
        email,
        companyId: user.companyId,
        req,
        userId: user._id,
      });
      return sendError(res, 401, 'User account is inactive');
    }

    if (typeof user.resetLoginAttempts === 'function') {
      await user.resetLoginAttempts();
    }

    if (user.companyId && !isPlatformWorkspaceUser) {
      await ensureCompanySaaSSetup(user.companyId);
    }

    const subscription =
      user.companyId && !isPlatformWorkspaceUser
        ? await getEffectiveSubscription(user.companyId, {
          includeUsage: false,
        })
        : null;
    const fullUser = await User.findById(user._id).select('-password');
    const serializedUser = await serializeAuthUser(
      fullUser,
      isPlatformWorkspaceUser ? null : company,
      {
        subscription,
      }
    );
    const redirectPath = getWorkspaceRedirectPath(roleKey);

    const token = jwt.sign(
      {
        userId: user._id,
        companyId: user.companyId || null,
        role: user.role,
        primaryRoleKey: fullUser.primaryRoleKey || user.role,
        email: user.email,
        workspaceZone: isPlatformWorkspaceUser ? 'platform' : 'tenant',
      },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRES }
    );

    setAuthSessionCookie(res, token);

    sendSuccess(res, 200, 'Login successful', {
      token,
      user: serializedUser,
      redirectPath,
    });
  } catch (error) {
    sendError(res, 500, 'Login failed', error.message);
  }
};

// ==================== LOGOUT ====================
exports.logout = async (req, res) => {
  try {
    clearAuthSessionCookie(res);
    sendSuccess(res, 200, 'Logout successful');
  } catch (error) {
    sendError(res, 500, 'Logout failed', error.message);
  }
};

// ==================== INVITE ACTIVATION ====================
exports.validateTenantAdminInvite = async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const result = await getInviteValidationPayload(token);

    if (result.state !== 'valid') {
      const statusCode = ['expired', 'used', 'replaced'].includes(result.state) ? 410 : 400;
      return sendError(res, statusCode, result.reason, {
        ...(result.payload || {}),
        state: result.state,
      });
    }

    return sendSuccess(res, 200, 'Invite validated successfully', result.payload);
  } catch (error) {
    return sendError(res, 500, 'Failed to validate invite', error.message);
  }
};

exports.acceptTenantAdminInvite = async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');

    if (!token || !password) {
      return sendError(res, 400, 'Invite token and password are required');
    }

    if (password.length < 8) {
      return sendError(res, 400, 'Password must be at least 8 characters');
    }

    const inviteResult = await acceptTenantAdminInvite({
      token,
      password,
    });

    if (inviteResult.state !== 'accepted') {
      const statusCode = ['expired', 'used', 'replaced'].includes(inviteResult.state) ? 410 : 400;
      return sendError(res, statusCode, inviteResult.reason, {
        ...(inviteResult.payload || {}),
        state: inviteResult.state,
      });
    }

    const { user, company } = inviteResult;

    await AuditLog.logAction(
      {
        companyId: company._id,
        branchId: user.branchId || null,
        userId: user._id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'tenant_admin_invite_accepted',
        actionType: 'auth_invite',
        module: 'auth',
        resource: 'tenant_admin_invite',
        resourceId: inviteResult.invite._id,
        targetId: user._id,
        resourceName: company.name,
        changes: {
          after: {
            acceptedAt: inviteResult.invite.usedAt,
          },
        },
        status: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
      {
        loginUrl: buildTenantLoginUrl({ companyId: company._id }),
      }
    );

    if (!company.isActive || company.isPaused) {
      clearAuthSessionCookie(res);
      return sendSuccess(
        res,
        200,
        'Password set successfully. This tenant workspace is not active yet.',
        {
          requiresActivation: true,
          loginUrl: buildTenantLoginUrl({ companyId: company._id }),
          companyId: company._id,
          tenantName: company.name,
          supportEmail: company?.settings?.supportEmail || company?.email || '',
          workspaceState:
            String(company.pauseReason || '').trim().toLowerCase() ===
            'awaiting platform activation'
              ? 'awaiting_activation'
              : 'inactive',
          pauseReason: company.pauseReason || '',
        }
      );
    }

    await ensureCompanySaaSSetup(user.companyId);
    const subscription = await getEffectiveSubscription(user.companyId, {
      includeUsage: false,
    });
    const fullUser = await User.findById(user._id).select('-password');
    const serializedUser = await serializeAuthUser(fullUser, company, {
      subscription,
    });

    const sessionToken = jwt.sign(
      {
        userId: user._id,
        companyId: user.companyId,
        role: user.role,
        primaryRoleKey: fullUser.primaryRoleKey || user.role,
        email: user.email,
      },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRES }
    );

    setAuthSessionCookie(res, sessionToken);

    return sendSuccess(res, 200, 'Invite accepted successfully', {
      token: sessionToken,
      user: serializedUser,
      redirectPath: '/tenant/dashboard',
      invite: {
        companyId: company._id,
        tenantName: company.name,
        acceptedAt: inviteResult.invite.usedAt,
      },
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to accept invite', error.message);
  }
};

// ==================== PASSWORD RECOVERY ====================
exports.requestPasswordReset = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return sendError(res, 400, 'Email is required');
    }

    const user = await User.findOne({ email }).select('+passwordResetTokenHash +passwordResetExpiresAt');
    if (!user || !user.isActive) {
      return sendSuccess(
        res,
        200,
        'If that account exists, a reset link has been prepared.'
      );
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = buildPasswordResetTokenHash(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);

    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpiresAt = expiresAt;
    user.passwordResetRequestedAt = new Date();
    await user.save();

    const frontendBaseUrl =
      process.env.FRONTEND_URL ||
      String(process.env.FRONTEND_URLS || '')
        .split(',')
        .map((value) => String(value || '').trim())
        .find(Boolean) ||
      'http://localhost:3000';

    const payload = {
      message: 'If that account exists, a reset link has been prepared.',
    };

    if ((process.env.NODE_ENV || 'development') !== 'production') {
      payload.recovery = buildPasswordResetResponse({
        token: rawToken,
        frontendBaseUrl,
      });
    }

    return sendSuccess(res, 200, payload.message, payload);
  } catch (error) {
    return sendError(res, 500, 'Failed to prepare the password reset flow', error.message);
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');

    if (!token || !password) {
      return sendError(res, 400, 'Reset token and password are required');
    }

    if (password.length < 8) {
      return sendError(res, 400, 'Password must be at least 8 characters');
    }

    const tokenHash = buildPasswordResetTokenHash(token);
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true,
    }).select('+passwordResetTokenHash +passwordResetExpiresAt +password');

    if (!user) {
      return sendError(res, 400, 'The reset link is invalid or has expired');
    }

    user.password = password;
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    user.passwordResetRequestedAt = null;
    user.loginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    clearAuthSessionCookie(res);

    return sendSuccess(res, 200, 'Password reset successful');
  } catch (error) {
    return sendError(res, 500, 'Failed to reset password', error.message);
  }
};

// ==================== GET ME ====================
exports.getMe = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'Authentication required');
    }

    const roleKey = getResolvedRoleKey(req.user);
    const isPlatformWorkspaceUser =
      isPlatformWorkspaceRole(roleKey) && !Boolean(req.isOwnerImpersonation);

    if (!req.user.isActive || (!req.company && !isPlatformWorkspaceUser)) {
      return sendError(res, 404, 'User not found');
    }

    const serializedUser = await serializeAuthUser(
      req.user,
      isPlatformWorkspaceUser ? null : req.company,
      {
        branch: req.user.branchId,
        effectiveAccess: req.user.effectiveAccess,
        subscription: isPlatformWorkspaceUser ? null : req.subscription || null,
        impersonation: {
          isOwnerImpersonation: req.isOwnerImpersonation,
          impersonatedBy: req.impersonatedBy,
        },
      },
    );
    res.set('Cache-Control', 'no-store');
    res.set('Vary', 'Authorization, Cookie');
    sendSuccess(res, 200, 'User profile retrieved', serializedUser);
  } catch (error) {
    sendError(res, 500, 'Failed to get profile', error.message);
  }
};

// ==================== LIST COMPANY USERS ====================
exports.getCompanyUsers = async (req, res) => {
  try {
    const isCompactView = String(req.query.compact || '').toLowerCase() === 'dashboard';
    const query = {
      companyId: req.companyId,
      isActive: true,
    };

    if (req.query.role) {
      query.role = String(req.query.role).toLowerCase();
    }

    if (req.query.branchId) {
      query.branchId = req.query.branchId;
    }

    const users = await User.find(query)
      .select(
        isCompactView
          ? 'name email role primaryRoleKey branchId avatar jobTitle department isOnline lastSeen isHeadOffice managerEnabled countries createdAt'
          : 'name email role primaryRoleKey branchId avatar jobTitle department isOnline lastSeen isHeadOffice managerEnabled countries permissionBundleIds roleId permissions fieldAccessOverrides updatedAt'
      )
      .populate('branchId', 'name code isHeadOffice')
      .sort({ name: 1 })
      .lean();

    if (isCompactView) {
      res.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
      return sendSuccess(res, 200, 'Company users retrieved', {
        users: users.map((user) => serializeCompactUser(user)),
      });
    }

    const enrichedUsers = await Promise.all(
      users.map(async (user) => ({
        ...(await serializeAuthUser(user, null, { branch: user.branchId })),
      }))
    );

    sendSuccess(res, 200, 'Company users retrieved', { users: enrichedUsers });
  } catch (error) {
    sendError(res, 500, 'Failed to get company users', error.message);
  }
};
