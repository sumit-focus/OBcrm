const express = require('express');
const router = express.Router();
const applicantController = require('../controllers/applicant.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

router.use(protect);

router.get('/', requirePermission('applications', 'view'), applicantController.getApplications);
router.get('/lookup', requirePermission('applications', 'view'), applicantController.getApplicationsLookup);
router.post('/', requirePermission('applications', 'create'), applicantController.createApplication);
router.patch(
  '/:id/status',
  requirePermission('applications', 'edit'),
  applicantController.updateApplicationStatus
);
router.patch(
  '/:id/final-choice',
  requirePermission('applications', 'edit'),
  applicantController.setFinalChoice
);

// Document management. Two-phase upload: presign → client uploads to S3 → finalize.
router.post(
  '/:id/documents/presign',
  requirePermission('applications', 'edit'),
  applicantController.presignApplicationDocumentUpload
);
router.post(
  '/:id/documents/:documentId/finalize',
  requirePermission('applications', 'edit'),
  applicantController.finalizeApplicationDocumentUpload
);
router.get(
  '/:id/documents/:documentId/download-url',
  requirePermission('applications', 'view'),
  applicantController.getApplicationDocumentDownloadUrl
);

// Legacy URL-only flow (kept for backward compatibility — no scan).
router.post(
  '/:id/documents',
  requirePermission('applications', 'edit'),
  applicantController.addApplicationDocument
);
router.patch(
  '/:id/documents/:documentId',
  requirePermission('applications', 'edit'),
  applicantController.updateApplicationDocument
);
router.delete(
  '/:id/documents/:documentId',
  requirePermission('applications', 'edit'),
  applicantController.removeApplicationDocument
);

module.exports = router;
