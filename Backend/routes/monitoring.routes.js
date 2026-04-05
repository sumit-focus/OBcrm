const express = require('express');
const router = express.Router();
const monitoringController = require('../controllers/monitoring.controller');
const { protect } = require('../middleware/AuthMiddleware');

// Apply authentication middleware
router.use(protect);

// GET /api/monitoring/errors - Get error statistics
router.get('/errors', monitoringController.getErrorStats);

// GET /api/monitoring/errors/recent - Get recent errors
router.get('/errors/recent', monitoringController.getRecentErrors);

// DELETE /api/monitoring/errors - Clear error logs
router.delete('/errors', monitoringController.clearErrorLogs);

module.exports = router;
