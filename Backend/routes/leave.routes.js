const express = require('express');
const leaveController = require('../controllers/leave.controller');
const { protect, restrict, requirePermission } = require('../middleware/AuthMiddleware');

const router = express.Router();

router.use(protect);

const leaveApproverRoles = [
  'admin',
  'tenant_admin',
  'head_office_admin',
  'manager',
  'branch_manager',
  'branch_admin',
];

router.get('/', requirePermission('leave', 'view'), leaveController.getLeaveRequests);
router.post('/', requirePermission('leave', 'create'), leaveController.createLeaveRequest);
router.patch(
  '/:id/review',
  restrict(...leaveApproverRoles),
  requirePermission('leave', 'approve'),
  leaveController.reviewLeaveRequest
);

module.exports = router;
