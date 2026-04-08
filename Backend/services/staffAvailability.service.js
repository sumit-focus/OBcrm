const mongoose = require('mongoose');
const AttendanceRecord = require('../models/AttendanceRecord');
const LeaveRequest = require('../models/LeaveRequest');

const getDateKey = (value = new Date()) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString().slice(0, 10);
};

const getStartOfDayUtc = (value = new Date()) => {
  const key = getDateKey(value);
  return key ? new Date(`${key}T00:00:00.000Z`) : null;
};

const getEndOfDayUtc = (value = new Date()) => {
  const key = getDateKey(value);
  return key ? new Date(`${key}T23:59:59.999Z`) : null;
};

const getUserAvailability = async ({
  companyId,
  userId,
  targetDate = new Date(),
}) => {
  if (!companyId || !userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    return {
      isAvailable: false,
      reason: 'invalid_user',
      detail: 'A valid user is required for availability checks.',
    };
  }

  const dayStart = getStartOfDayUtc(targetDate);
  const dayEnd = getEndOfDayUtc(targetDate);
  const dateKey = getDateKey(targetDate);

  const [leaveRequest, attendanceRecord] = await Promise.all([
    LeaveRequest.findOne({
      companyId,
      userId,
      status: 'approved',
      startDate: { $lte: dayEnd },
      endDate: { $gte: dayStart },
    })
      .select('startDate endDate reason status')
      .lean(),
    AttendanceRecord.findOne({
      companyId,
      userId,
      dateKey,
    })
      .select('status checkInAt checkOutAt notes')
      .lean(),
  ]);

  if (leaveRequest) {
    return {
      isAvailable: false,
      reason: 'approved_leave',
      detail: leaveRequest.reason || 'The employee is on approved leave.',
      leaveRequest,
      attendanceRecord,
    };
  }

  if (attendanceRecord && ['absent', 'leave'].includes(attendanceRecord.status)) {
    return {
      isAvailable: false,
      reason: attendanceRecord.status,
      detail: attendanceRecord.notes || 'The employee is unavailable for this assignment.',
      attendanceRecord,
    };
  }

  return {
    isAvailable: true,
    reason: 'available',
    detail: 'The employee is available.',
    attendanceRecord,
  };
};

const getUsersOnLeaveForDate = async ({ companyId, branchId = null, targetDate = new Date() }) => {
  const dayStart = getStartOfDayUtc(targetDate);
  const dayEnd = getEndOfDayUtc(targetDate);

  const query = {
    companyId,
    status: 'approved',
    startDate: { $lte: dayEnd },
    endDate: { $gte: dayStart },
  };

  if (branchId) {
    query.branchId = branchId;
  }

  return LeaveRequest.find(query)
    .populate('userId', 'name email primaryRoleKey role avatar')
    .sort({ startDate: 1 })
    .lean();
};

module.exports = {
  getDateKey,
  getStartOfDayUtc,
  getEndOfDayUtc,
  getUserAvailability,
  getUsersOnLeaveForDate,
};
