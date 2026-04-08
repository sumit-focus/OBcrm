const express = require('express');
const attendanceController = require('../controllers/attendance.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', requirePermission('attendance', 'view'), attendanceController.getAttendanceRecords);
router.post('/check-in', requirePermission('attendance', 'create'), attendanceController.checkIn);
router.post('/check-out', requirePermission('attendance', 'create'), attendanceController.checkOut);
router.post('/mark', requirePermission('attendance', 'edit'), attendanceController.markAttendance);

module.exports = router;
