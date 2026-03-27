const express = require('express');
const controller = require('../controllers/sales.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');
const { checkPlatformControlAccess, checkSuperAdmin } = require('../middleware/authorize');

const router = express.Router();

router.use(protect);
router.use(checkSuperAdmin);

router.get(
  '/dashboard',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getDashboard
);
router.get(
  '/config',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getConfig
);
router.put(
  '/config',
  checkPlatformControlAccess('manage'),
  requirePermission('sales', 'manage'),
  controller.updateConfig
);
router.get(
  '/pipeline',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getPipeline
);
router.get(
  '/leads',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.listLeads
);
router.post(
  '/leads',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'create'),
  controller.createLead
);
router.get(
  '/leads/:id',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getLeadDetail
);
router.patch(
  '/leads/:id',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.updateLead
);
router.post(
  '/leads/:id/move',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.moveLeadStage
);
router.post(
  '/leads/:id/activities',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.addActivity
);
router.post(
  '/leads/:id/tasks',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.createTask
);
router.post(
  '/tasks/:id/complete',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'complete'),
  controller.completeTask
);
router.post(
  '/leads/:id/demos',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.scheduleDemo
);
router.patch(
  '/demos/:id',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.updateDemo
);
router.post(
  '/leads/:id/proposals',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.createProposal
);
router.patch(
  '/proposals/:id',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.updateProposal
);
router.get(
  '/lookup',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getLookup
);
router.patch(
  '/lookup/:id',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.patchLookupRow
);
router.post(
  '/lookup/bulk-update',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.bulkUpdateLookup
);
router.get(
  '/lookup/views',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getLookupViews
);
router.post(
  '/lookup/views',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'edit'),
  controller.saveLookupView
);
router.get(
  '/lookup/export',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'export'),
  controller.exportLookup
);
router.get(
  '/accounts',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.listAccounts
);
router.get(
  '/accounts/:id',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getAccountDetail
);
router.get(
  '/accounts/:id/prefill',
  checkPlatformControlAccess('view'),
  requirePermission('sales', 'view'),
  controller.getAccountPrefill
);
router.post(
  '/accounts/:id/link-tenant',
  checkPlatformControlAccess('manage'),
  requirePermission('sales', 'manage'),
  controller.linkAccountToTenant
);
router.post(
  '/reminders/run',
  checkPlatformControlAccess('manage'),
  requirePermission('sales', 'manage'),
  controller.runReminderSweep
);

module.exports = router;
