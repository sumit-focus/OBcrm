const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/visaWorkflow.controller');
const {
  protect,
  restrict,
  requirePermission,
} = require('../middleware/AuthMiddleware');

router.use(protect);

const visaStaffRoles = ['admin', 'tenant_admin', 'head_office_admin', 'visa_officer', 'manager', 'branch_manager'];

router.post('/:id/generate-workflow', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.generateWorkflow);
router.post('/:id/update-stage', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.updateStage);
router.post('/:id/submit', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.submitApplication);
router.post('/:id/approve', restrict(...visaStaffRoles), requirePermission('visa', 'approve'), ctrl.approveApplication);
router.post('/:id/reject', restrict(...visaStaffRoles), requirePermission('visa', 'approve'), ctrl.rejectApplication);
router.post('/:id/appeal', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.appealApplication);
router.post('/:id/predeparture-complete', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.predepartureComplete);

module.exports = router;
