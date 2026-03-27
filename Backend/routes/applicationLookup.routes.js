const express = require('express');
const applicantController = require('../controllers/applicant.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', requirePermission('applications', 'view'), applicantController.getApplicationsLookup);
router.post(
  '/bulk-update',
  requirePermission('applications', 'edit'),
  applicantController.bulkUpdateLookup
);
router.get('/views', requirePermission('applications', 'view'), applicantController.getLookupViews);
router.post('/views', requirePermission('applications', 'edit'), applicantController.saveLookupView);
router.get('/export', requirePermission('applications', 'export'), applicantController.exportLookup);
router.patch('/:id', requirePermission('applications', 'edit'), applicantController.patchLookupRow);

module.exports = router;
