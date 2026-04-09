const express = require('express');
const authController = require('../../../controllers/auth.controller');
const {
  enforceLimit,
  protect,
  requirePermission,
} = require('../../../middleware/AuthMiddleware');

const router = express.Router();

router.post('/register/company', authController.registerCompany);
router.post('/invite/validate', authController.validateTenantAdminInvite);
router.post('/invite/accept', authController.acceptTenantAdminInvite);
router.post('/forgot-password', authController.requestPasswordReset);
router.post('/reset-password', authController.resetPassword);
router.post(
  '/register',
  protect,
  enforceLimit('users'),
  requirePermission('users', 'create'),
  authController.register
);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/me', protect, authController.getMe);
router.get(
  '/users',
  protect,
  requirePermission('users', 'view'),
  authController.getCompanyUsers
);

module.exports = router;
