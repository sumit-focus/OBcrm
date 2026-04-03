const mongoose = require('mongoose');
const LeaveRequest = require('../models/LeaveRequest');
const AttendanceRecord = require('../models/AttendanceRecord');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  buildScopedClause,
  mergeFiltersWithAnd,
  hasPermission,
} = require('../services/accessControl.service');
const {
  getDateKey,
  getStartOfDayUtc,
  getEndOfDayUtc,
} = require('../services/staffAvailability.service');
const { createNotification } = require('../services/notification.service');

const getScopedLeaveFilter = async (req, extra = {}) =>
  mergeFiltersWithAnd(
    { companyId: new mongoose.Types.ObjectId(req.companyId) },
    await buildScopedClause(req.user, 'leave', {
      branchField: 'branchId',
      assigneeFields: ['userId', 'reviewedBy'],
      creatorFields: ['userId', 'reviewedBy'],
      ownerFields: ['userId'],
    }),
    extra
  );

const normalizeDate = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const enumerateDateRange = (startDate, endDate) => {
  const dates = [];
  const cursor = getStartOfDayUtc(startDate);
  const lastDay = getEndOfDayUtc(endDate);

  while (cursor && lastDay && cursor <= lastDay) {
    dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
};

const resolveApproverRecipients = async ({ companyId, branchId }) => {
  const branchObjectId = mongoose.Types.ObjectId.isValid(String(branchId || ''))
    ? new mongoose.Types.ObjectId(String(branchId))
    : null;

  const recipients = await User.find({
    companyId,
    isActive: true,
    $or: [
      { primaryRoleKey: { $in: ['head_office_admin', 'branch_manager', 'tenant_admin', 'admin'] } },
      { role: { $in: ['head_office_admin', 'branch_manager', 'tenant_admin', 'admin'] } },
    ],
    ...(branchObjectId
      ? {
        $and: [
          {
            $or: [
              { branchId: branchObjectId },
              { accessibleBranchIds: branchObjectId },
              { isHeadOffice: true },
            ],
          },
        ],
      }
      : {}),
  })
    .select('_id')
    .lean();

  return recipients.map((recipient) => String(recipient._id));
};

const syncApprovedLeaveToAttendance = async (leaveRequest, reviewerId) => {
  const dates = enumerateDateRange(leaveRequest.startDate, leaveRequest.endDate);
  await Promise.all(
    dates.map((date) =>
      AttendanceRecord.findOneAndUpdate(
        {
          companyId: leaveRequest.companyId,
          userId: leaveRequest.userId,
          dateKey: getDateKey(date),
        },
        {
          $set: {
            branchId: leaveRequest.branchId || null,
            date: getStartOfDayUtc(date),
            status: 'leave',
            notes: leaveRequest.reason,
            updatedBy: reviewerId || null,
          },
          $setOnInsert: {
            createdBy: reviewerId || null,
          },
        },
        { upsert: true, runValidators: true }
      )
    )
  );
};

exports.getLeaveRequests = async (req, res) => {
  try {
    const extraFilter = {};
    if (req.query.status) {
      extraFilter.status = String(req.query.status).trim().toLowerCase();
    }

    if (req.query.userId && mongoose.Types.ObjectId.isValid(String(req.query.userId))) {
      extraFilter.userId = new mongoose.Types.ObjectId(String(req.query.userId));
    }

    if (req.query.from || req.query.to) {
      extraFilter.startDate = {};
      if (req.query.from) {
        extraFilter.startDate.$gte = getStartOfDayUtc(req.query.from);
      }
      if (req.query.to) {
        extraFilter.startDate.$lte = getEndOfDayUtc(req.query.to);
      }
    }

    const requests = await LeaveRequest.find(await getScopedLeaveFilter(req, extraFilter))
      .populate('userId', 'name email role primaryRoleKey avatar branchId')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, 'Leave requests retrieved successfully', requests);
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch leave requests', error.message);
  }
};

exports.createLeaveRequest = async (req, res) => {
  try {
    const startDate = normalizeDate(req.body.startDate);
    const endDate = normalizeDate(req.body.endDate);
    if (!startDate || !endDate) {
      return sendError(res, 400, 'Valid startDate and endDate are required');
    }

    if (endDate < startDate) {
      return sendError(res, 400, 'endDate must be the same day or after startDate');
    }

    const reason = String(req.body.reason || '').trim();
    if (!reason) {
      return sendError(res, 400, 'Leave reason is required');
    }

    const existingOverlap = await LeaveRequest.findOne({
      companyId: req.companyId,
      userId: req.user._id,
      status: { $in: ['pending', 'approved'] },
      startDate: { $lte: getEndOfDayUtc(endDate) },
      endDate: { $gte: getStartOfDayUtc(startDate) },
    })
      .select('_id status startDate endDate')
      .lean();

    if (existingOverlap) {
      return sendError(
        res,
        409,
        'An overlapping leave request already exists for this date range'
      );
    }

    const leaveRequest = await LeaveRequest.create({
      companyId: req.companyId,
      branchId: req.user?.branchId?._id || req.user?.branchId || null,
      userId: req.user._id,
      startDate: getStartOfDayUtc(startDate),
      endDate: getEndOfDayUtc(endDate),
      reason,
      status: 'pending',
    });

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: leaveRequest.branchId,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'create',
      resource: 'leave_request',
      resourceId: leaveRequest._id,
      resourceName: `${req.user.name} leave request`,
    });

    const recipients = await resolveApproverRecipients({
      companyId: new mongoose.Types.ObjectId(req.companyId),
      branchId: leaveRequest.branchId,
    });

    await Promise.all(
      recipients.map((userId) =>
        createNotification({
          companyId: req.companyId,
          branchId: leaveRequest.branchId,
          userId,
          type: 'approval',
          title: 'New leave request pending review',
          message: `${req.user.name} requested leave from ${getDateKey(startDate)} to ${getDateKey(endDate)}.`,
          entityType: 'leave_request',
          entityId: leaveRequest._id,
          link: '/tenant/leave',
          metadata: {
            eventKey: `leave-request-created:${leaveRequest._id}:${userId}`,
            event: 'leave_request_created',
          },
        })
      )
    );

    return sendSuccess(res, 201, 'Leave request created successfully', leaveRequest);
  } catch (error) {
    return sendError(res, 400, 'Failed to create leave request', error.message);
  }
};

exports.reviewLeaveRequest = async (req, res) => {
  try {
    const nextStatus = String(req.body.status || '').trim().toLowerCase();
    if (!['approved', 'rejected', 'cancelled'].includes(nextStatus)) {
      return sendError(res, 400, 'status must be approved, rejected, or cancelled');
    }

    const leaveRequest = await LeaveRequest.findOne(await getScopedLeaveFilter(req, { _id: req.params.id }));
    if (!leaveRequest) {
      return sendError(res, 404, 'Leave request not found');
    }

    const isSelfCancel = String(leaveRequest.userId) === String(req.user._id) && nextStatus === 'cancelled';
    const canReview =
      hasPermission(req.user, 'leave', 'manage') ||
      hasPermission(req.user, 'leave', 'approve') ||
      hasPermission(req.user, 'leave', 'reject') ||
      isSelfCancel;

    if (!canReview) {
      return sendError(res, 403, 'You do not have permission to review this leave request');
    }

    leaveRequest.status = nextStatus;
    leaveRequest.decisionNote = String(req.body.decisionNote || '').trim();
    leaveRequest.reviewedBy = req.user._id;
    leaveRequest.reviewedAt = new Date();
    await leaveRequest.save();

    if (nextStatus === 'approved') {
      await syncApprovedLeaveToAttendance(leaveRequest, req.user._id);
    }

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: leaveRequest.branchId,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'review',
      resource: 'leave_request',
      resourceId: leaveRequest._id,
      targetId: leaveRequest.userId,
      resourceName: `Leave ${nextStatus}`,
      changes: {
        after: {
          status: nextStatus,
          decisionNote: leaveRequest.decisionNote,
        },
      },
    });

    await createNotification({
      companyId: req.companyId,
      branchId: leaveRequest.branchId,
      userId: leaveRequest.userId,
      type: 'approval',
      title: `Leave request ${nextStatus}`,
      message: `Your leave request from ${getDateKey(leaveRequest.startDate)} to ${getDateKey(leaveRequest.endDate)} was ${nextStatus}.`,
      entityType: 'leave_request',
      entityId: leaveRequest._id,
      link: '/tenant/leave',
      metadata: {
        eventKey: `leave-request-reviewed:${leaveRequest._id}:${nextStatus}:${leaveRequest.userId}`,
        event: 'leave_request_reviewed',
      },
    });

    return sendSuccess(res, 200, 'Leave request updated successfully', leaveRequest);
  } catch (error) {
    return sendError(res, 400, 'Failed to update leave request', error.message);
  }
};
