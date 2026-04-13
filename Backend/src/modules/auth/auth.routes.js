const express = require('express');
const authController = require('../../../controllers/auth.controller');
const {
  enforceLimit,
  protect,
  requirePermission,
} = require('../../../middleware/AuthMiddleware');
const {
  loginRateLimiter,
  passwordRecoveryRateLimiter,
  passwordSetupRateLimiter,
} = require('./auth.rate-limit');

const router = express.Router();

router.post('/register/company', authController.registerCompany);
router.post('/invite/validate', authController.validateTenantAdminInvite);
router.post('/invite/accept', passwordSetupRateLimiter, authController.acceptTenantAdminInvite);
router.post('/forgot-password', passwordRecoveryRateLimiter, authController.requestPasswordReset);
router.post('/reset-password', passwordSetupRateLimiter, authController.resetPassword);
router.post(
  '/register',
  protect,
  enforceLimit('users'),
  requirePermission('users', 'create'),
  authController.register
);
router.post('/login', loginRateLimiter, authController.login);
router.post('/logout', authController.logout);
router.get('/me', protect, authController.getMe);
router.get(
  '/users',
  protect,
  requirePermission('users', 'view'),
  authController.getCompanyUsers
);

module.exports = router;
