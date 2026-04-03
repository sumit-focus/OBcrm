const mongoose = require('mongoose');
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
  getUserAvailability,
  getUsersOnLeaveForDate,
} = require('../services/staffAvailability.service');

const toObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(String(value || ''))
    ? new mongoose.Types.ObjectId(String(value))
    : null;

const getScopedAttendanceFilter = async (req, extra = {}) =>
  mergeFiltersWithAnd(
    { companyId: new mongoose.Types.ObjectId(req.companyId) },
    await buildScopedClause(req.user, 'attendance', {
      branchField: 'branchId',
      assigneeFields: ['userId'],
      creatorFields: ['createdBy', 'updatedBy'],
      ownerFields: ['userId'],
    }),
    extra
  );

const normalizeDate = (value, fallback = new Date()) => {
  const parsed = value ? new Date(value) : new Date(fallback);
  return Number.isNaN(parsed.getTime()) ? new Date(fallback) : parsed;
};

const serializeAttendanceRecord = (record) => {
  const plainRecord = record?.toObject ? record.toObject() : record;
  const isCheckedIn = Boolean(plainRecord?.checkInAt);
  const isCheckedOut = Boolean(plainRecord?.checkOutAt);

  return {
    ...plainRecord,
    isCheckedIn,
    isCheckedOut,
  };
};

exports.getAttendanceRecords = async (req, res) => {
  try {
    const targetDate = normalizeDate(req.query.date);
    const dateKey = getDateKey(targetDate);
    const dateFilter = req.query.date
      ? { dateKey }
      : {
        date: {
          $gte: getStartOfDayUtc(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
          $lte: getEndOfDayUtc(new Date()),
        },
      };

    const extraFilter = { ...dateFilter };
    if (req.query.status) {
      extraFilter.status = String(req.query.status).trim().toLowerCase();
    }

    if (req.query.userId) {
      const userId = toObjectId(req.query.userId);
      if (!userId) {
        return sendError(res, 400, 'Invalid userId');
      }
      extraFilter.userId = userId;
    }

    const records = await AttendanceRecord.find(await getScopedAttendanceFilter(req, extraFilter))
      .populate('userId', 'name email role primaryRoleKey avatar branchId')
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const usersOnLeave = req.query.date
      ? await getUsersOnLeaveForDate({
        companyId: new mongoose.Types.ObjectId(req.companyId),
        branchId: req.query.branchId || null,
        targetDate,
      })
      : [];

    return sendSuccess(res, 200, 'Attendance records retrieved successfully', {
      records: records.map(serializeAttendanceRecord),
      usersOnLeave,
      dateKey,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch attendance records', error.message);
  }
};

exports.checkIn = async (req, res) => {
  try {
    const targetDate = new Date();
    const dateKey = getDateKey(targetDate);
    const availability = await getUserAvailability({
      companyId: new mongoose.Types.ObjectId(req.companyId),
      userId: req.user._id,
      targetDate,
    });

    if (!availability.isAvailable) {
      return sendError(
        res,
        409,
        'You cannot check in while marked unavailable',
        availability.detail
      );
    }

    const record = await AttendanceRecord.findOneAndUpdate(
      {
        companyId: req.companyId,
        userId: req.user._id,
        dateKey,
      },
      {
        $set: {
          branchId: req.user?.branchId?._id || req.user?.branchId || null,
          date: getStartOfDayUtc(targetDate),
          status: req.body.status === 'late' ? 'late' : 'present',
          notes: String(req.body.notes || '').trim(),
          updatedBy: req.user._id,
        },
        $setOnInsert: {
          createdBy: req.user._id,
        },
        $max: {
          checkInAt: new Date(),
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    )
      .populate('userId', 'name email role primaryRoleKey avatar')
      .lean();

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: req.user?.branchId?._id || req.user?.branchId || null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'check_in',
      resource: 'attendance',
      resourceId: record._id,
      resourceName: `${req.user.name} ${dateKey}`,
    });

    return sendSuccess(res, 200, 'Check-in recorded successfully', serializeAttendanceRecord(record));
  } catch (error) {
    return sendError(res, 400, 'Failed to record check-in', error.message);
  }
};

exports.checkOut = async (req, res) => {
  try {
    const targetDate = new Date();
    const dateKey = getDateKey(targetDate);
    const record = await AttendanceRecord.findOneAndUpdate(
      await getScopedAttendanceFilter(req, {
        userId: req.user._id,
        dateKey,
      }),
      {
        $set: {
          checkOutAt: new Date(),
          updatedBy: req.user._id,
          notes: String(req.body.notes || '').trim(),
        },
      },
      { new: true, runValidators: true }
    )
      .populate('userId', 'name email role primaryRoleKey avatar')
      .lean();

    if (!record) {
      return sendError(res, 404, 'No attendance record found for today');
    }

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: record.branchId || null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'check_out',
      resource: 'attendance',
      resourceId: record._id,
      resourceName: `${req.user.name} ${dateKey}`,
    });

    return sendSuccess(res, 200, 'Check-out recorded successfully', serializeAttendanceRecord(record));
  } catch (error) {
    return sendError(res, 400, 'Failed to record check-out', error.message);
  }
};

exports.markAttendance = async (req, res) => {
  try {
    const canManageAttendance =
      hasPermission(req.user, 'attendance', 'manage') || hasPermission(req.user, 'attendance', 'edit');
    if (!canManageAttendance) {
      return sendError(res, 403, 'You do not have permission to mark attendance for staff');
    }

    const userId = toObjectId(req.body.userId);
    if (!userId) {
      return sendError(res, 400, 'Valid userId is required');
    }

    const staffUser = await User.findOne({
      _id: userId,
      companyId: req.companyId,
      isActive: true,
    })
      .select('_id name email branchId role primaryRoleKey')
      .lean();

    if (!staffUser) {
      return sendError(res, 404, 'Employee not found in your tenant');
    }

    const targetDate = normalizeDate(req.body.date);
    const dateKey = getDateKey(targetDate);
    const status = ['present', 'absent', 'leave', 'late'].includes(String(req.body.status || '').toLowerCase())
      ? String(req.body.status).toLowerCase()
      : 'present';

    const update = {
      branchId: req.body.branchId || staffUser.branchId || null,
      userId,
      date: getStartOfDayUtc(targetDate),
      dateKey,
      status,
      notes: String(req.body.notes || '').trim(),
      updatedBy: req.user._id,
    };

    if (req.body.checkInAt) {
      update.checkInAt = normalizeDate(req.body.checkInAt);
    }

    if (req.body.checkOutAt) {
      update.checkOutAt = normalizeDate(req.body.checkOutAt);
    }

    const record = await AttendanceRecord.findOneAndUpdate(
      {
        companyId: req.companyId,
        userId,
        dateKey,
      },
      {
        $set: update,
        $setOnInsert: {
          createdBy: req.user._id,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    )
      .populate('userId', 'name email role primaryRoleKey avatar')
      .lean();

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: record.branchId || null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'mark_attendance',
      resource: 'attendance',
      resourceId: record._id,
      targetId: record.userId?._id || record.userId,
      resourceName: `${staffUser.name} ${dateKey}`,
      changes: {
        after: {
          status: record.status,
          checkInAt: record.checkInAt,
          checkOutAt: record.checkOutAt,
        },
      },
    });

    return sendSuccess(res, 200, 'Attendance updated successfully', serializeAttendanceRecord(record));
  } catch (error) {
    return sendError(res, 400, 'Failed to update attendance', error.message);
  }
};
