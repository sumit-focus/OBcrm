const express = require('express');
const router = express.Router({ mergeParams: true });
const ctrl = require('../controllers/visaFinancial.controller');
const {
  protect,
  restrict,
  requirePermission,
} = require('../middleware/AuthMiddleware');

router.use(protect);

const visaStaffRoles = ['admin', 'tenant_admin', 'head_office_admin', 'visa_officer', 'manager', 'branch_manager'];

router.get('/', requirePermission('visa', 'view'), ctrl.getFinancial);
router.post('/', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.createFinancial);
router.put('/', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.updateFinancial);
router.post('/recalculate', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.recalculateFinancial);

module.exports = router;
