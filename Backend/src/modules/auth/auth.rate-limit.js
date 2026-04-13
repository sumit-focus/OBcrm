const rateLimit = require('express-rate-limit');
const { logSecurityEvent } = require('../../../utils/securityLog');

const buildAuthLimiter = ({
  windowMs,
  max,
  event,
  retryMessage,
  skipSuccessfulRequests = true,
}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator: (req) => req.ip || req.headers['x-forwarded-for'] || 'unknown',
    handler: (req, res) => {
      logSecurityEvent(event, {
        ip: req.ip,
        path: req.originalUrl || req.url,
        method: req.method,
      });

      res.status(429).json({
        success: false,
        message: retryMessage,
      });
    },
  });

const AUTH_RATE_LIMITS = {
  login: {
    windowMs: 15 * 60 * 1000,
    max: 10,
  },
  recovery: {
    windowMs: 15 * 60 * 1000,
    max: 5,
  },
  passwordSetup: {
    windowMs: 15 * 60 * 1000,
    max: 10,
  },
};

const loginRateLimiter = buildAuthLimiter({
  ...AUTH_RATE_LIMITS.login,
  event: 'auth_route_rate_limited',
  retryMessage: 'Too many login attempts from this IP. Please try again later.',
});

const passwordRecoveryRateLimiter = buildAuthLimiter({
  ...AUTH_RATE_LIMITS.recovery,
  event: 'password_recovery_rate_limited',
  retryMessage:
    'Too many password recovery requests from this IP. Please try again later.',
});

const passwordSetupRateLimiter = buildAuthLimiter({
  ...AUTH_RATE_LIMITS.passwordSetup,
  event: 'password_setup_rate_limited',
  retryMessage:
    'Too many password setup or reset attempts from this IP. Please try again later.',
});

module.exports = {
  AUTH_RATE_LIMITS,
  loginRateLimiter,
  passwordRecoveryRateLimiter,
  passwordSetupRateLimiter,
};
