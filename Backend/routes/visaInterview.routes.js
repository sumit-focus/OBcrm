const express = require('express');
const router = express.Router({ mergeParams: true });
const ctrl = require('../controllers/visaInterview.controller');
const {
  protect,
  restrict,
  requirePermission,
} = require('../middleware/AuthMiddleware');

router.use(protect);

const visaStaffRoles = ['admin', 'tenant_admin', 'head_office_admin', 'visa_officer', 'manager', 'branch_manager'];

router.get('/', requirePermission('visa', 'view'), ctrl.getInterview);
router.post('/schedule', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.scheduleInterview);
router.post('/complete', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.completeInterview);

module.exports = router;
