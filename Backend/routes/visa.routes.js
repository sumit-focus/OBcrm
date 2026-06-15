const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/visa.controller');
const {
  protect,
  restrict,
  requirePermission,
} = require('../middleware/AuthMiddleware');

router.use(protect);

const visaStaffRoles = ['admin', 'tenant_admin', 'head_office_admin', 'visa_officer', 'manager', 'branch_manager'];
const visaAdminRoles = ['admin', 'tenant_admin', 'head_office_admin'];

// ─── Visa Rules (admin-managed) ──────────────────────────────────────────────
router.get('/rules', requirePermission('visa', 'view'), ctrl.getVisaRules);
router.post('/rules', restrict(...visaAdminRoles), requirePermission('visa', 'manage'), ctrl.createVisaRule);
router.get('/rules/country/:countryCode', requirePermission('visa', 'view'), ctrl.getVisaRuleByCountry);
router.get('/rules/:id', requirePermission('visa', 'view'), ctrl.getVisaRuleById);
router.put('/rules/:id', restrict(...visaAdminRoles), requirePermission('visa', 'manage'), ctrl.updateVisaRule);
router.delete('/rules/:id', restrict(...visaAdminRoles), requirePermission('visa', 'manage'), ctrl.deleteVisaRule);

// ─── Dashboard ────────────────────────────────────────────────────────────────
router.get('/dashboard', requirePermission('visa', 'view'), ctrl.getVisaDashboard);

// ─── Visa Applications (CRUD) ─────────────────────────────────────────────────
router.get('/', requirePermission('visa', 'view'), ctrl.getVisaApplications);
router.post('/', restrict(...visaStaffRoles), requirePermission('visa', 'create'), ctrl.createVisaApplication);
router.get('/:id', requirePermission('visa', 'view'), ctrl.getVisaApplicationById);
router.put('/:id', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.updateVisaApplication);
router.delete('/:id', restrict(...visaAdminRoles), requirePermission('visa', 'delete'), ctrl.deleteVisaApplication);

// ─── Workflow Actions (officer / admin only) ─────────────────────────────────
router.post('/:id/generate-workflow', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.generateWorkflow);
router.post('/:id/update-stage', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.updateStage);
router.post('/:id/submit', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.submitApplication);
router.post('/:id/request-additional-docs', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.requestAdditionalDocs);
router.post('/:id/approve', restrict(...visaStaffRoles), requirePermission('visa', 'approve'), ctrl.approveVisa);
router.post('/:id/reject', restrict(...visaStaffRoles), requirePermission('visa', 'approve'), ctrl.rejectVisa);
router.post('/:id/appeal', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.appealVisa);
router.post('/:id/predeparture-complete', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.completePredeparture);

// ─── Biometrics (no dedicated sub-router; kept here) ─────────────────────────
router.post('/:id/biometrics/schedule', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.scheduleBiometrics);
router.post('/:id/biometrics/complete', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.completeBiometrics);

// Checklist, Financial Assessment, Interview, Risk Assessment, and Export are served by the
// dedicated sub-routers under /api/visa-applications/:id/{checklist,financial,interview,risk,export}.
// They are intentionally NOT re-declared here to avoid two controllers writing different
// collections for the same URL.

// ─── Email AI Tracking ────────────────────────────────────────────────────────
router.post('/:id/sync-emails', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.syncVisaEmails);
router.post('/:id/process-email-signals', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.processVisaEmailSignals);
router.post('/:id/link-email', restrict(...visaStaffRoles), requirePermission('visa', 'edit'), ctrl.linkEmailToVisaCase);
router.get('/:id/timeline', requirePermission('visa', 'view'), ctrl.getVisaTimeline);
router.post('/:id/manual-override', restrict(...visaAdminRoles), requirePermission('visa', 'manage'), ctrl.manualStatusOverride);

module.exports = router;
