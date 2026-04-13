const crypto = require('crypto');
const ejs = require('ejs');
const fs = require('fs');
const path = require('path');
const AuthInvite = require('../models/AuthInvite');
const Company = require('../models/Company');
const User = require('../models/User');
const EmailService = require('../utils/EmailService');
const { getEffectiveBranding } = require('../utils/branding');

const INVITE_TYPE = 'tenant_admin_activation';
const DEFAULT_INVITE_TTL_HOURS = 72;
const DEFAULT_PLATFORM_NAME = 'Trust Education CRM';
const DEFAULT_RESEND_COOLDOWN_MINUTES = 10;
const DEFAULT_MAX_SENDS_PER_24H = 5;
const inviteTemplatePath = path.join(__dirname, '..', 'templates', 'tenant_admin_invite.ejs');

const toTrimmedString = (value = '') => String(value || '').trim();
const toDateOrNull = (value) => {
  if (!value) {
    return null;
  }

  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getFrontendBaseUrl = () =>
  process.env.FRONTEND_URL ||
  String(process.env.FRONTEND_URLS || '')
    .split(',')
    .map((entry) => toTrimmedString(entry))
    .find(Boolean) ||
  'http://localhost:3000';

const getPlatformName = () => toTrimmedString(process.env.PLATFORM_NAME) || DEFAULT_PLATFORM_NAME;

const getInviteTtlMs = () => {
  const configuredHours = Number(
    process.env.TENANT_ADMIN_INVITE_TTL_HOURS || DEFAULT_INVITE_TTL_HOURS
  );
  const safeHours =
    Number.isFinite(configuredHours) && configuredHours > 0
      ? configuredHours
      : DEFAULT_INVITE_TTL_HOURS;
  return safeHours * 60 * 60 * 1000;
};

const getInviteResendCooldownMs = () => {
  const configuredMinutes = Number(
    process.env.TENANT_ADMIN_INVITE_RESEND_COOLDOWN_MINUTES ||
      DEFAULT_RESEND_COOLDOWN_MINUTES
  );
  const safeMinutes =
    Number.isFinite(configuredMinutes) && configuredMinutes >= 0
      ? configuredMinutes
      : DEFAULT_RESEND_COOLDOWN_MINUTES;
  return safeMinutes * 60 * 1000;
};

const getInviteDailyLimit = () => {
  const configuredLimit = Number(
    process.env.TENANT_ADMIN_INVITE_MAX_SENDS_PER_24H || DEFAULT_MAX_SENDS_PER_24H
  );
  return Number.isFinite(configuredLimit) && configuredLimit > 0
    ? configuredLimit
    : DEFAULT_MAX_SENDS_PER_24H;
};

const buildInviteTokenHash = (token) =>
  crypto.createHash('sha256').update(String(token || '')).digest('hex');

const buildTemporaryPassword = (length = 32) => {
  const alphabet =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?';
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('');
};

const buildInviteUrl = ({ token, companyId }) => {
  const url = new URL('/invite/accept', getFrontendBaseUrl().replace(/\/+$/, '/'));
  url.searchParams.set('token', token);
  url.searchParams.set('companyId', String(companyId || ''));
  return url.toString();
};

const buildTenantLoginUrl = ({ companyId }) => {
  const url = new URL('/login', getFrontendBaseUrl().replace(/\/+$/, '/'));
  url.searchParams.set('companyId', String(companyId || ''));
  return url.toString();
};

const normalizeDelivery = (delivery = {}) => {
  const normalizedStatus = toTrimmedString(
    delivery.status ||
      (delivery.errorCode || delivery.errorMessage
        ? 'failed'
        : delivery.messageId || delivery.response || delivery.transportMode || delivery.mode
          ? 'sent'
          : 'pending')
  ).toLowerCase();
  const safeErrorMessage = toTrimmedString(
    delivery.errorMessageSafe || delivery.errorMessage
  );

  return {
    status: normalizedStatus || 'pending',
    attemptedAt: toDateOrNull(delivery.attemptedAt),
    mode: toTrimmedString(delivery.transportMode || delivery.mode),
    messageId: toTrimmedString(delivery.messageId),
    response: toTrimmedString(delivery.response),
    accepted: Array.isArray(delivery.accepted) ? delivery.accepted : [],
    rejected: Array.isArray(delivery.rejected) ? delivery.rejected : [],
    errorCode: toTrimmedString(delivery.errorCode),
    errorMessageSafe: safeErrorMessage,
    errorMessage: safeErrorMessage,
  };
};

const getWorkspaceState = (company) => {
  if (!company?.isActive || company?.isPaused) {
    if (toTrimmedString(company?.pauseReason).toLowerCase() === 'awaiting platform activation') {
      return 'awaiting_activation';
    }

    return 'inactive';
  }

  return 'active';
};

const getInviteLifecycleState = (invite) => {
  if (!invite) {
    return 'missing';
  }

  if (invite.usedAt) {
    return 'used';
  }

  if (invite.revokedAt) {
    return 'replaced';
  }

  if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
    return 'expired';
  }

  if (invite.delivery?.status === 'failed') {
    return 'delivery_failed';
  }

  return 'pending';
};

const renderInviteHtml = async (payload) => {
  if (fs.existsSync(inviteTemplatePath)) {
    return ejs.renderFile(inviteTemplatePath, payload);
  }

  return `
    <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6;">
      <h1 style="margin-bottom: 12px;">You have been invited to ${payload.tenantName}</h1>
      <p>Hello ${payload.recipientName},</p>
      <p>You have been invited to access ${payload.tenantName} on ${payload.platformName} as ${payload.roleLabel}.</p>
      <p>Login email: <strong>${payload.loginEmail}</strong></p>
      <p>
        <a href="${payload.inviteUrl}" style="display:inline-block; padding:12px 18px; border-radius:12px; background:#113a63; color:#ffffff; text-decoration:none; font-weight:600;">
          Activate your workspace
        </a>
      </p>
      <p>This secure link expires on ${payload.expiresAtLabel}.</p>
      <p>If the button does not work, copy this URL into your browser:</p>
      <p><a href="${payload.inviteUrl}">${payload.inviteUrl}</a></p>
      <p>After you set your password, sign in at <a href="${payload.loginUrl}">${payload.loginUrl}</a>.</p>
      <p>Support: ${payload.supportEmail || 'Contact your platform administrator'}</p>
    </div>
  `;
};

const buildInviteText = ({
  recipientName,
  tenantName,
  platformName,
  roleLabel,
  loginEmail,
  inviteUrl,
  loginUrl,
  expiresAtLabel,
  supportEmail,
}) => `
Hello ${recipientName},

You have been invited to access ${tenantName} on ${platformName} as ${roleLabel}.

Login email:
${loginEmail}

Activate your workspace:
${inviteUrl}

If you need to return to sign-in later, use:
${loginUrl}

This secure link expires on ${expiresAtLabel}.

Need help? Contact ${supportEmail || 'your platform administrator'}.
`.trim();

const buildInviteStatusPayload = ({ state, invite, company, user }) => {
  const workspaceState = getWorkspaceState(company);

  return {
    state,
    inviteId: invite?._id || null,
    companyId: company?._id || null,
    tenantName: company?.name || '',
    email: user?.email || invite?.email || '',
    name: user?.name || '',
    role: user?.primaryRoleKey || user?.role || invite?.role || '',
    expiresAt: invite?.expiresAt || null,
    sentAt: invite?.sentAt || null,
    lastSentAt: invite?.lastSentAt || null,
    usedAt: invite?.usedAt || null,
    revokedAt: invite?.revokedAt || null,
    loginUrl: company?._id ? buildTenantLoginUrl({ companyId: company._id }) : '/login',
    branding: company ? getEffectiveBranding(company) : null,
    supportEmail: company?.settings?.supportEmail || company?.email || '',
    workspaceIsActive: workspaceState === 'active',
    workspaceState,
    pauseReason: company?.pauseReason || '',
  };
};

const buildInviteResendEligibility = ({ invite = null, recentInviteCount = 0 }) => {
  const dailyLimit = getInviteDailyLimit();
  const cooldownMs = getInviteResendCooldownMs();

  if (invite?.usedAt) {
    return {
      canResendNow: false,
      state: 'invite_already_used',
      cooldownActive: false,
      dailyLimitReached: false,
      canRetryAt: null,
      retryAfterSeconds: null,
      recentInviteCount,
      dailyLimit,
      cooldownMinutes: Math.floor(cooldownMs / 60000),
    };
  }

  if (
    invite?.lastSentAt &&
    cooldownMs > 0 &&
    invite.lastSentAt.getTime() + cooldownMs > Date.now()
  ) {
    const canRetryAt = new Date(invite.lastSentAt.getTime() + cooldownMs);

    return {
      canResendNow: false,
      state: 'cooldown_active',
      cooldownActive: true,
      dailyLimitReached: false,
      canRetryAt,
      retryAfterSeconds: Math.max(1, Math.ceil((canRetryAt.getTime() - Date.now()) / 1000)),
      recentInviteCount,
      dailyLimit,
      cooldownMinutes: Math.floor(cooldownMs / 60000),
    };
  }

  if (recentInviteCount >= dailyLimit) {
    return {
      canResendNow: false,
      state: 'daily_limit_reached',
      cooldownActive: false,
      dailyLimitReached: true,
      canRetryAt: null,
      retryAfterSeconds: null,
      recentInviteCount,
      dailyLimit,
      cooldownMinutes: Math.floor(cooldownMs / 60000),
    };
  }

  return {
    canResendNow: true,
    state: 'can_resend_now',
    cooldownActive: false,
    dailyLimitReached: false,
    canRetryAt: null,
    retryAfterSeconds: null,
    recentInviteCount,
    dailyLimit,
    cooldownMinutes: Math.floor(cooldownMs / 60000),
  };
};

const getRecentInviteCount = async ({ companyId, userId }) =>
  AuthInvite.countDocuments({
    companyId,
    userId,
    type: INVITE_TYPE,
    createdAt: {
      $gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
    },
  });

const buildInvitePresentation = ({
  invite,
  company,
  user,
  inviteUrl,
  loginUrl,
  delivery = null,
  resendEligibility = null,
}) => {
  const normalizedDelivery = normalizeDelivery(delivery || invite.delivery || {});

  return {
    id: invite._id,
    type: invite.type,
    email: user.email,
    role: user.primaryRoleKey || user.role,
    companyId: company._id,
    tenantName: company.name,
    expiresAt: invite.expiresAt,
    sentAt: invite.sentAt,
    lastSentAt: invite.lastSentAt,
    usedAt: invite.usedAt,
    revokedAt: invite.revokedAt,
    state: getInviteLifecycleState(invite),
    workspaceState: getWorkspaceState(company),
    pauseReason: company.pauseReason || '',
    supportEmail: company?.settings?.supportEmail || company?.email || '',
    loginUrl,
    delivery: normalizedDelivery,
    deliveryErrorSummary:
      normalizedDelivery.errorMessageSafe || normalizedDelivery.errorMessage || '',
    resendEligibility,
    ...(((process.env.NODE_ENV || 'development') !== 'production' && inviteUrl)
      ? { inviteUrl }
      : {}),
  };
};

const loadInviteContext = async (invite) => {
  if (!invite) {
    return null;
  }

  const [company, user] = await Promise.all([
    Company.findById(invite.companyId).lean(),
    User.findById(invite.userId).lean(),
  ]);

  if (!company || !user) {
    return null;
  }

  if (String(user.companyId) !== String(company._id)) {
    return null;
  }

  return {
    company,
    user,
  };
};

const resolveInviteByToken = async (token) => {
  const normalizedToken = toTrimmedString(token);
  if (!normalizedToken) {
    return {
      state: 'invalid',
      reason: 'Invite token is required.',
      payload: buildInviteStatusPayload({ state: 'invalid' }),
    };
  }

  const tokenHash = buildInviteTokenHash(normalizedToken);
  const invite = await AuthInvite.findOne({
    type: INVITE_TYPE,
    tokenHash,
  }).select('+tokenHash');

  if (!invite) {
    return {
      state: 'invalid',
      reason: 'This invite link is invalid.',
      payload: buildInviteStatusPayload({ state: 'invalid' }),
    };
  }

  const context = await loadInviteContext(invite);
  if (!context) {
    return {
      state: 'invalid',
      reason: 'The invite could not be matched to an active tenant user.',
      payload: buildInviteStatusPayload({ state: 'invalid', invite }),
    };
  }

  if (invite.revokedAt) {
    return {
      state: 'replaced',
      reason: 'This invite link has been replaced by a newer invite.',
      invite,
      company: context.company,
      user: context.user,
      payload: buildInviteStatusPayload({
        state: 'replaced',
        invite,
        company: context.company,
        user: context.user,
      }),
    };
  }

  if (invite.usedAt) {
    return {
      state: 'used',
      reason: 'This invite link has already been used.',
      invite,
      company: context.company,
      user: context.user,
      payload: buildInviteStatusPayload({
        state: 'used',
        invite,
        company: context.company,
        user: context.user,
      }),
    };
  }

  if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
    return {
      state: 'expired',
      reason: 'This invite link has expired.',
      invite,
      company: context.company,
      user: context.user,
      payload: buildInviteStatusPayload({
        state: 'expired',
        invite,
        company: context.company,
        user: context.user,
      }),
    };
  }

  return {
    state: 'valid',
    invite,
    company: context.company,
    user: context.user,
    payload: buildInviteStatusPayload({
      state: 'valid',
      invite,
      company: context.company,
      user: context.user,
    }),
  };
};

const sendTenantAdminInviteEmail = async ({ company, user, inviteUrl, loginUrl, expiresAt }) => {
  const branding = getEffectiveBranding(company);
  const supportEmail = company?.settings?.supportEmail || company?.email || '';
  const expiresAtLabel = new Date(expiresAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const payload = {
    platformName: getPlatformName(),
    tenantName: company.name,
    recipientName: user.name || user.email,
    roleLabel: 'Tenant Admin',
    loginEmail: user.email,
    inviteUrl,
    loginUrl,
    expiresAtLabel,
    supportEmail,
    branding,
  };

  const subject = `You've been invited to access ${company.name} on ${getPlatformName()}`;
  const html = await renderInviteHtml(payload);
  const text = buildInviteText(payload);

  return EmailService.send({
    to: user.email,
    subject,
    html,
    text,
  });
};

const resolveTenantAdminUser = async (company) => {
  if (!company?._id) {
    return null;
  }

  if (company.owner) {
    const owner = await User.findOne({
      _id: company.owner,
      companyId: company._id,
      deletedAt: null,
    });

    if (owner) {
      return owner;
    }
  }

  const privilegedUser = await User.findOne({
    companyId: company._id,
    role: { $in: ['head_office_admin', 'admin', 'branch_manager'] },
    deletedAt: null,
  }).sort({ isHeadOffice: -1, createdAt: 1 });

  if (privilegedUser) {
    return privilegedUser;
  }

  return User.findOne({
    companyId: company._id,
    deletedAt: null,
  }).sort({ createdAt: 1 });
};

const issueTenantAdminInvite = async ({ company, user, actor = null, source = 'tenant_provisioning' }) => {
  if (!company?._id || !user?._id) {
    throw new Error('Company and user are required to issue a tenant admin invite.');
  }

  const revokableInvites = await AuthInvite.find({
    companyId: company._id,
    userId: user._id,
    type: INVITE_TYPE,
    usedAt: null,
    revokedAt: null,
  })
    .select('_id')
    .lean();
  const revokedInviteIds = revokableInvites.map((record) => record._id);

  if (revokedInviteIds.length) {
    await AuthInvite.updateMany(
      {
        _id: { $in: revokedInviteIds },
      },
      {
        $set: {
          revokedAt: new Date(),
        },
      }
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(Date.now() + getInviteTtlMs());
  const invite = await AuthInvite.create({
    companyId: company._id,
    userId: user._id,
    email: user.email,
    role: user.primaryRoleKey || user.role,
    type: INVITE_TYPE,
    tokenHash: buildInviteTokenHash(rawToken),
    expiresAt,
    sentAt: now,
    lastSentAt: now,
    createdBy: actor?._id || null,
    createdByRole: actor?.role || '',
    delivery: {
      status: 'pending',
    },
    metadata: {
      source,
      revokedInviteIds,
    },
  });

  const inviteUrl = buildInviteUrl({
    token: rawToken,
    companyId: company._id,
  });
  const loginUrl = buildTenantLoginUrl({
    companyId: company._id,
  });

  let delivery = normalizeDelivery({
    status: 'pending',
  });
  let deliveryFailed = false;
  let deliveryError = null;

  try {
    delivery = normalizeDelivery(
      await sendTenantAdminInviteEmail({
        company,
        user,
        inviteUrl,
        loginUrl,
        expiresAt,
      })
    );
  } catch (error) {
    deliveryFailed = true;
    deliveryError = {
      code: toTrimmedString(error.code),
      responseCode: Number(error.responseCode || 0) || null,
      message: toTrimmedString(error.errorMessageSafe || error.message),
    };
    delivery = normalizeDelivery({
      status: 'failed',
      attemptedAt: now,
      transportMode:
        toTrimmedString(error.transportMode) || EmailService.getConfigurationStatus().mode,
      errorCode: deliveryError.code,
      errorMessageSafe: deliveryError.message,
      errorMessage: deliveryError.message,
      response: deliveryError.responseCode ? String(deliveryError.responseCode) : '',
    });
  }

  invite.delivery = delivery;
  invite.lastSentAt = now;
  invite.metadata = {
    ...(invite.metadata || {}),
    deliveryFailed,
    deliveryError,
  };
  await invite.save();

  const recentInviteCount = await getRecentInviteCount({
    companyId: company._id,
    userId: user._id,
  });
  const resendEligibility = buildInviteResendEligibility({
    invite,
    recentInviteCount,
  });

  return {
    invite,
    rawToken,
    inviteUrl,
    loginUrl,
    expiresAt,
    delivery,
    deliveryFailed,
    deliveryError,
    sendStatus: deliveryFailed ? 'failed' : 'sent',
    replacementStatus: revokedInviteIds.length ? 'invite_replaced' : 'not_applicable',
    revokedInviteIds,
    revokedCount: revokedInviteIds.length,
    presentation: buildInvitePresentation({
      invite,
      company,
      user,
      inviteUrl,
      loginUrl,
      delivery,
      resendEligibility,
    }),
  };
};

const getInviteValidationPayload = async (token) => resolveInviteByToken(token);

const acceptTenantAdminInvite = async ({ token, password }) => {
  const result = await resolveInviteByToken(token);
  if (result.state !== 'valid') {
    return result;
  }

  const user = await User.findById(result.user._id).select(
    '+password +passwordResetTokenHash +passwordResetExpiresAt'
  );

  if (!user) {
    return {
      state: 'invalid',
      reason: 'The invited user could not be found.',
      payload: buildInviteStatusPayload({
        state: 'invalid',
        invite: result.invite,
        company: result.company,
        user: result.user,
      }),
    };
  }

  user.password = password;
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordResetRequestedAt = null;
  user.loginAttempts = 0;
  user.lockUntil = null;
  user.isActive = true;
  user.lastLogin = new Date();
  await user.save();

  result.invite.usedAt = new Date();
  await result.invite.save();

  return {
    state: 'accepted',
    invite: result.invite,
    company: result.company,
    user,
    payload: buildInviteStatusPayload({
      state: 'accepted',
      invite: result.invite,
      company: result.company,
      user,
    }),
  };
};

const getLatestTenantAdminInvite = async ({ company, user = null }) => {
  if (!company?._id) {
    return null;
  }

  const resolvedUser = user || (await resolveTenantAdminUser(company));
  if (!resolvedUser?._id) {
    return null;
  }

  const invite = await AuthInvite.findOne({
    companyId: company._id,
    userId: resolvedUser._id,
    type: INVITE_TYPE,
  }).sort({ createdAt: -1 });

  if (!invite) {
    return null;
  }

  const recentInviteCount = await getRecentInviteCount({
    companyId: company._id,
    userId: resolvedUser._id,
  });

  return buildInvitePresentation({
    invite,
    company,
    user: resolvedUser,
    loginUrl: buildTenantLoginUrl({ companyId: company._id }),
    delivery: invite.delivery || {},
    resendEligibility: buildInviteResendEligibility({
      invite,
      recentInviteCount,
    }),
  });
};

const resendTenantAdminInvite = async ({ company, actor = null, source = 'super_admin_resend' }) => {
  if (!company?._id) {
    throw new Error('Tenant company is required to resend the admin invite.');
  }

  const user = await resolveTenantAdminUser(company);
  if (!user) {
    const error = new Error('No tenant admin user is available for invite resend.');
    error.code = 'INVITE_USER_NOT_FOUND';
    throw error;
  }

  const latestInvite = await AuthInvite.findOne({
    companyId: company._id,
    userId: user._id,
    type: INVITE_TYPE,
  }).sort({ createdAt: -1 });

  if (latestInvite?.usedAt) {
    const error = new Error(
      'This tenant admin invite has already been accepted. Use password recovery instead of resending the original invite.'
    );
    error.code = 'INVITE_ALREADY_ACCEPTED';
    throw error;
  }

  const cooldownMs = getInviteResendCooldownMs();
  if (
    latestInvite?.lastSentAt &&
    cooldownMs > 0 &&
    latestInvite.lastSentAt.getTime() + cooldownMs > Date.now()
  ) {
    const canRetryAt = new Date(latestInvite.lastSentAt.getTime() + cooldownMs);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((canRetryAt.getTime() - Date.now()) / 1000)
    );
    const error = new Error(
      `A fresh invite was already sent recently. You can resend again after ${canRetryAt.toLocaleString()}.`
    );
    error.code = 'INVITE_RESEND_COOLDOWN';
    error.status = 'cooldown_blocked';
    error.canRetryAt = canRetryAt;
    error.retryAfterSeconds = retryAfterSeconds;
    throw error;
  }

  const recentInviteCount = await getRecentInviteCount({
    companyId: company._id,
    userId: user._id,
  });

  if (recentInviteCount >= getInviteDailyLimit()) {
    const error = new Error(
      'This tenant admin invite has reached the daily resend limit. Please wait before sending another email.'
    );
    error.code = 'INVITE_RESEND_RATE_LIMIT';
    error.status = 'daily_limit_blocked';
    error.recentInviteCount = recentInviteCount;
    throw error;
  }

  return {
    ...(await issueTenantAdminInvite({
      company,
      user,
      actor,
      source,
    })),
    user,
    previousInviteId: latestInvite?._id || null,
  };
};

module.exports = {
  INVITE_TYPE,
  buildInviteTokenHash,
  buildInviteUrl,
  buildTenantLoginUrl,
  buildTemporaryPassword,
  getInviteValidationPayload,
  issueTenantAdminInvite,
  acceptTenantAdminInvite,
  getLatestTenantAdminInvite,
  resendTenantAdminInvite,
};
