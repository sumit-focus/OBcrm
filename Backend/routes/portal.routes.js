const express = require('express');
const rateLimit = require('express-rate-limit');
const portalController = require('../controllers/portal.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');
const { protectPortal } = require('../middleware/PortalAuthMiddleware');
const {
  loginRateLimiter,
  passwordSetupRateLimiter,
} = require('../src/modules/auth/auth.rate-limit');
const { logSecurityEvent } = require('../utils/securityLog');

const router = express.Router();

// The shared passwordRecoveryRateLimiter has skipSuccessfulRequests=true, which
// is wrong for our forgot-password endpoint because we deliberately return 200
// for both hits and misses (to avoid email enumeration). With success-skipping
// on, an attacker could enumerate unlimited identifiers. This limiter counts
// every attempt regardless of status.
const portalForgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  keyGenerator: (req) => req.ip || req.headers['x-forwarded-for'] || 'unknown',
  handler: (req, res) => {
    logSecurityEvent('portal_forgot_password_rate_limited', {
      ip: req.ip,
      path: req.originalUrl || req.url,
      method: req.method,
    });
    res.status(429).json({
      success: false,
      message: 'Too many password reset requests from this IP. Please try again later.',
    });
  },
});

router.post('/student/login', loginRateLimiter, portalController.studentLogin);
router.post('/student/logout', portalController.studentLogout);
router.post('/agent/login', loginRateLimiter, portalController.agentLogin);
router.post('/agent/logout', portalController.agentLogout);

// Public reset flow — rate limited by IP. Forgot-password is always 200 so the
// rate limiter does not double up by counting only failures (skipSuccessful
// would defeat the limit on the public endpoint).
router.post(
  '/student/forgot-password',
  portalForgotPasswordLimiter,
  portalController.requestStudentPortalReset
);
router.post(
  '/student/reset-password',
  passwordSetupRateLimiter,
  portalController.resetStudentPortalPassword
);

router.use('/students/:id/access', protect, requirePermission('students', 'edit'));
router.get('/students/:id/access', portalController.getStudentPortalAccess);
router.post('/students/:id/access', portalController.createStudentPortalAccess);
router.patch('/students/:id/access', portalController.setStudentPortalAccessEnabled);

router.use('/students/:id/generate-access', protect, requirePermission('students', 'edit'));
router.post('/students/:id/generate-access', portalController.generateStudentPortalAccess);

router.use('/agents/:id/access', protect, requirePermission('users', 'edit'));
router.post('/agents/:id/access', portalController.createAgentPortalAccess);

router.get('/student/me', protectPortal('student'), portalController.getStudentPortalProfile);
router.post(
  '/student/change-password',
  protectPortal('student'),
  portalController.changeStudentPortalPassword
);
router.get('/agent/me', protectPortal('agent'), portalController.getAgentPortalProfile);
router.post('/agent/leads', protectPortal('agent'), portalController.createAgentLeadReferral);

module.exports = router;
