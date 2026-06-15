const express = require('express');
const router = express.Router();
const monitoringController = require('../controllers/monitoring.controller');
const { protect, restrict } = require('../middleware/AuthMiddleware');
const { checkSuperAdmin } = require('../middleware/authorize');

// Monitoring is platform-only: it surfaces server-wide error logs.
router.use(protect);
router.use(restrict('super_admin', 'super_admin_manager'));
router.use(checkSuperAdmin);

// GET /api/monitoring/errors - Get error statistics
router.get('/errors', monitoringController.getErrorStats);

// GET /api/monitoring/errors/recent - Get recent errors
router.get('/errors/recent', monitoringController.getRecentErrors);

// DELETE /api/monitoring/errors - Clear error logs
router.delete('/errors', monitoringController.clearErrorLogs);

module.exports = router;
