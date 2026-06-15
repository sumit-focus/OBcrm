const express = require('express');
const router = express.Router({ mergeParams: true });
const ctrl = require('../controllers/visaChecklist.controller');
const {
  protect,
  restrict,
  requirePermission,
} = require('../middleware/AuthMiddleware');

router.use(protect);

const visaStaffRoles = ['admin', 'tenant_admin', 'head_office_admin', 'visa_officer', 'manager', 'branch_manager'];

router.get('/', requirePermission('visa', 'view'), ctrl.getChecklist);
router.post('/item', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.addChecklistItem);
router.put('/item/:itemId', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.updateChecklistItem);
router.post('/verify/:itemId', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.verifyChecklistItem);
router.post('/reject/:itemId', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.rejectChecklistItem);

module.exports = router;
