const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/visaApplication.controller');
const {
  protect,
  restrict,
  requirePermission,
} = require('../middleware/AuthMiddleware');

router.use(protect);

const visaStaffRoles = ['admin', 'tenant_admin', 'head_office_admin', 'visa_officer', 'manager', 'branch_manager'];
const visaAdminRoles = ['admin', 'tenant_admin', 'head_office_admin'];

router.get('/', requirePermission('visa', 'view'), ctrl.getVisaApplications);
router.get('/:id', requirePermission('visa', 'view'), ctrl.getVisaApplicationById);
router.post('/', restrict(...visaStaffRoles), requirePermission('visa', 'create'), ctrl.createVisaApplication);
router.put('/:id', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.updateVisaApplication);
router.delete('/:id', restrict(...visaAdminRoles), requirePermission('visa', 'delete'), ctrl.deleteVisaApplication);

module.exports = router;
