const SLAConfig = require('../models/SLAConfig');
const WorkingScheduleConfig = require('../models/WorkingScheduleConfig');

const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];
const DEFAULT_START_HOUR = '10:00';
const DEFAULT_END_HOUR = '18:00';
const DEFAULT_SLOT_INTERVAL = 30;
const DEFAULT_TIMEZONE = 'UTC';

const normalizeTimeValue = (value = '') => {
  const normalized = String(value || '').trim();
  return /^\d{2}:\d{2}$/.test(normalized) ? normalized : '';
};

const toMinutes = (value = '') => {
  const normalized = normalizeTimeValue(value);
  if (!normalized) {
    return null;
  }

  const [hours, minutes] = normalized.split(':').map((item) => Number(item));
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null;
  }

  return hours * 60 + minutes;
};

const normalizeWorkingDays = (value = []) =>
  Array.from(
    new Set(
      (Array.isArray(value) ? value : [])
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item >= 0 && item <= 6)
    )
  ).sort((left, right) => left - right);

const normalizePositiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const hasOwn = (value, key) =>
  Boolean(value) && Object.prototype.hasOwnProperty.call(value, key);

const mergeDateAndTime = (value, timeValue = '') => {
  const scheduledAt = new Date(value);
  if (Number.isNaN(scheduledAt.getTime())) {
    return null;
  }

  const minutes = toMinutes(timeValue);
  if (minutes === null) {
    return scheduledAt;
  }

  scheduledAt.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return scheduledAt;
};

const roundUpToSlot = (date, slotInterval) => {
  const rounded = new Date(date);
  rounded.setSeconds(0, 0);

  const interval = normalizePositiveNumber(slotInterval, DEFAULT_SLOT_INTERVAL);
  const minutes = rounded.getMinutes();
  const remainder = minutes % interval;
  if (remainder) {
    rounded.setMinutes(minutes + (interval - remainder));
  }

  return rounded;
};

const normalizeScheduleConfig = (config = {}, { companyId, branchId = null } = {}) => ({
  companyId: config.companyId || companyId || null,
  branchId: config.branchId || branchId || null,
  workingDays: hasOwn(config, 'workingDays')
    ? normalizeWorkingDays(config.workingDays)
    : DEFAULT_WORKING_DAYS,
  startHour: hasOwn(config, 'startHour') || hasOwn(config, 'workingHoursStart')
    ? normalizeTimeValue(config.startHour || config.workingHoursStart)
    : DEFAULT_START_HOUR,
  endHour: hasOwn(config, 'endHour') || hasOwn(config, 'workingHoursEnd')
    ? normalizeTimeValue(config.endHour || config.workingHoursEnd)
    : DEFAULT_END_HOUR,
  slotInterval: normalizePositiveNumber(config.slotInterval, DEFAULT_SLOT_INTERVAL),
  timezone: String(config.timezone || DEFAULT_TIMEZONE).trim() || DEFAULT_TIMEZONE,
  reminderLeadMinutes: normalizePositiveNumber(config.reminderLeadMinutes, 60),
  reminderFrequencyMinutes: normalizePositiveNumber(config.reminderFrequencyMinutes, 180),
  escalationAfterMinutes: normalizePositiveNumber(config.escalationAfterMinutes, 1440),
  escalationRoleKeys: Array.isArray(config.escalationRoleKeys) ? config.escalationRoleKeys : [],
  escalationUserIds: Array.isArray(config.escalationUserIds) ? config.escalationUserIds : [],
  mandatoryNextFollowUp: config.mandatoryNextFollowUp !== false,
  allowBranchOverrides: config.allowBranchOverrides === true,
  isActive: config.isActive !== false,
  metadata: config.metadata || {},
});

const buildFallbackConfig = async ({ companyId, branchId = null }) => {
  const slaConfig = await SLAConfig.findOne({ companyId }).lean();
  return normalizeScheduleConfig(
    {
      companyId,
      branchId,
      workingDays: Array.isArray(slaConfig?.workingDays) ? slaConfig.workingDays : [],
      startHour: slaConfig?.workingHoursStart || '',
      endHour: slaConfig?.workingHoursEnd || '',
      reminderLeadMinutes: slaConfig?.firstFollowUpHours
        ? Number(slaConfig.firstFollowUpHours) * 60
        : 60,
      escalationAfterMinutes: slaConfig?.overdueReminderHours
        ? Number(slaConfig.overdueReminderHours) * 60
        : 1440,
      metadata: {
        source: 'sla',
        maxHoursBetweenFollowUps: Number(slaConfig?.maxHoursBetweenFollowUps || 0) || null,
      },
    },
    { companyId, branchId }
  );
};

const resolveWorkingSchedule = async ({ companyId, branchId = null }) => {
  const [tenantConfig, branchConfig] = await Promise.all([
    WorkingScheduleConfig.findOne({
      companyId,
      branchId: null,
      isActive: true,
    }).lean(),
    branchId
      ? WorkingScheduleConfig.findOne({
        companyId,
        branchId,
        isActive: true,
      }).lean()
      : null,
  ]);

  const fallbackConfig = await buildFallbackConfig({ companyId, branchId });
  const normalizedTenantConfig = tenantConfig
    ? {
      ...fallbackConfig,
      ...normalizeScheduleConfig(tenantConfig, { companyId, branchId: null }),
      metadata: {
        ...(fallbackConfig.metadata || {}),
        ...(tenantConfig.metadata || {}),
      },
    }
    : fallbackConfig;

  if (branchConfig && normalizedTenantConfig.allowBranchOverrides) {
    return {
      ...normalizedTenantConfig,
      ...normalizeScheduleConfig(branchConfig, { companyId, branchId }),
      metadata: {
        ...(normalizedTenantConfig.metadata || {}),
        ...(branchConfig.metadata || {}),
        source: 'branch_override',
      },
    };
  }

  return {
    ...normalizedTenantConfig,
    branchId: branchId || normalizedTenantConfig.branchId || null,
    metadata: {
      ...(normalizedTenantConfig.metadata || {}),
      source: tenantConfig ? 'tenant' : fallbackConfig.metadata?.source || 'default',
    },
  };
};

const isWithinWorkingWindow = (scheduledAt, schedule = {}) => {
  if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
    return false;
  }

  const normalizedSchedule = normalizeScheduleConfig(schedule);
  if (
    normalizedSchedule.workingDays.length &&
    !normalizedSchedule.workingDays.includes(scheduledAt.getDay())
  ) {
    return false;
  }

  const startMinutes = toMinutes(normalizedSchedule.startHour);
  const endMinutes = toMinutes(normalizedSchedule.endHour);
  if (startMinutes === null || endMinutes === null) {
    return true;
  }

  const scheduledMinutes = scheduledAt.getHours() * 60 + scheduledAt.getMinutes();
  if (startMinutes <= endMinutes) {
    return scheduledMinutes >= startMinutes && scheduledMinutes <= endMinutes;
  }

  return scheduledMinutes >= startMinutes || scheduledMinutes <= endMinutes;
};

const moveToDayStart = (date, schedule) => {
  const next = new Date(date);
  const startMinutes = toMinutes(schedule.startHour);
  next.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
  return next;
};

const getNearestValidFollowUpSlot = (value, schedule = {}, { minDate = null } = {}) => {
  const normalizedSchedule = normalizeScheduleConfig(schedule);
  const startMinutes = toMinutes(normalizedSchedule.startHour);
  const endMinutes = toMinutes(normalizedSchedule.endHour);

  if (startMinutes === null || endMinutes === null) {
    return null;
  }

  const floor = minDate instanceof Date && !Number.isNaN(minDate.getTime()) ? minDate : null;
  const seed = value instanceof Date ? new Date(value) : new Date(value);
  if (Number.isNaN(seed.getTime())) {
    return null;
  }

  let candidate = roundUpToSlot(
    floor && seed.getTime() < floor.getTime() ? new Date(floor) : seed,
    normalizedSchedule.slotInterval
  );

  for (let guard = 0; guard < 21; guard += 1) {
    candidate = roundUpToSlot(candidate, normalizedSchedule.slotInterval);

    if (
      normalizedSchedule.workingDays.length &&
      !normalizedSchedule.workingDays.includes(candidate.getDay())
    ) {
      candidate.setDate(candidate.getDate() + 1);
      candidate = moveToDayStart(candidate, normalizedSchedule);
      continue;
    }

    const candidateMinutes = candidate.getHours() * 60 + candidate.getMinutes();
    if (candidateMinutes < startMinutes) {
      candidate = moveToDayStart(candidate, normalizedSchedule);
      continue;
    }

    if (candidateMinutes > endMinutes) {
      candidate.setDate(candidate.getDate() + 1);
      candidate = moveToDayStart(candidate, normalizedSchedule);
      continue;
    }

    if (floor && candidate.getTime() <= floor.getTime()) {
      candidate = new Date(floor.getTime() + normalizedSchedule.slotInterval * 60 * 1000);
      continue;
    }

    return candidate;
  }

  return null;
};

const formatSlotHint = (slot) =>
  slot instanceof Date && !Number.isNaN(slot.getTime()) ? slot.toISOString() : '';

module.exports = {
  DEFAULT_END_HOUR,
  DEFAULT_SLOT_INTERVAL,
  DEFAULT_START_HOUR,
  DEFAULT_TIMEZONE,
  DEFAULT_WORKING_DAYS,
  formatSlotHint,
  getNearestValidFollowUpSlot,
  isWithinWorkingWindow,
  mergeDateAndTime,
  normalizeScheduleConfig,
  normalizeTimeValue,
  normalizeWorkingDays,
  resolveWorkingSchedule,
  toMinutes,
};
