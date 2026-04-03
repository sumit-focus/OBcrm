const express = require('express');
const multer = require('multer');
const workflowImportController = require('../controllers/workflowImport.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

router.use(protect);

router.post(
  '/',
  requirePermission('imports', 'execute'),
  upload.single('file'),
  workflowImportController.importWorkflowUpdates
);

module.exports = router;
