const express = require('express');
const leaveController = require('../controllers/leave.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', requirePermission('leave', 'view'), leaveController.getLeaveRequests);
router.post('/', requirePermission('leave', 'create'), leaveController.createLeaveRequest);
router.patch('/:id/review', leaveController.reviewLeaveRequest);

module.exports = router;
