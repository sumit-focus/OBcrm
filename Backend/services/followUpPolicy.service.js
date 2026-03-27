const SLAConfig = require('../models/SLAConfig');
const { getCountryWorkflow } = require('./countryWorkflow.service');

const TERMINAL_OUTCOMES = new Set([
  'converted_to_student',
  'closed_not_interested',
  'cold',
  'lead_cold',
  'closed',
  'lost',
]);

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

const validateWorkingWindow = (scheduledAt, policy = {}) => {
  if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
    throw new Error('A valid follow-up date and time is required.');
  }

  const workingDays = normalizeWorkingDays(policy.workingDays);
  if (workingDays.length && !workingDays.includes(scheduledAt.getDay())) {
    throw new Error('Follow-up scheduling is blocked outside configured working days.');
  }

  const startMinutes = toMinutes(policy.workingHoursStart);
  const endMinutes = toMinutes(policy.workingHoursEnd);
  if (startMinutes === null || endMinutes === null) {
    return;
  }

  const scheduledMinutes = scheduledAt.getHours() * 60 + scheduledAt.getMinutes();
  const withinStandardWindow =
    startMinutes <= endMinutes
      ? scheduledMinutes >= startMinutes && scheduledMinutes <= endMinutes
      : scheduledMinutes >= startMinutes || scheduledMinutes <= endMinutes;

  if (!withinStandardWindow) {
    throw new Error('Follow-up scheduling is blocked outside configured working hours.');
  }
};

const resolvePolicy = async ({ companyId, preferredCountries = [] }) => {
  const normalizedCountries = Array.isArray(preferredCountries)
    ? preferredCountries.filter(Boolean)
    : [preferredCountries].filter(Boolean);

  const [slaConfig, workflow] = await Promise.all([
    SLAConfig.findOne({ companyId }).lean(),
    normalizedCountries.length ? getCountryWorkflow(companyId, normalizedCountries[0]) : null,
  ]);

  return {
    maxHoursBetweenFollowUps:
      Number(
        workflow?.followUpRules?.recurringHours ||
          slaConfig?.maxHoursBetweenFollowUps ||
          0
      ) || null,
    workingDays: normalizeWorkingDays(slaConfig?.workingDays),
    workingHoursStart: normalizeTimeValue(slaConfig?.workingHoursStart),
    workingHoursEnd: normalizeTimeValue(slaConfig?.workingHoursEnd),
  };
};

const requiresNextFollowUp = (outcomeType = '') =>
  !TERMINAL_OUTCOMES.has(String(outcomeType || '').trim().toLowerCase());

const validateNextFollowUpSchedule = async ({
  companyId,
  preferredCountries = [],
  outcomeType,
  nextFollowUpDate,
  followUpTime,
  referenceDate = new Date(),
}) => {
  const policy = await resolvePolicy({ companyId, preferredCountries });
  const normalizedOutcome = String(outcomeType || '').trim().toLowerCase();

  if (!requiresNextFollowUp(normalizedOutcome)) {
    return {
      policy,
      scheduledAt: nextFollowUpDate
        ? mergeDateAndTime(nextFollowUpDate, followUpTime)
        : null,
    };
  }

  if (!nextFollowUpDate) {
    throw new Error(
      'Next follow-up date is required unless the lead is converted, closed, or marked cold.'
    );
  }

  const scheduledAt = mergeDateAndTime(nextFollowUpDate, followUpTime);
  if (!scheduledAt) {
    throw new Error('A valid next follow-up date is required.');
  }

  if (scheduledAt.getTime() <= referenceDate.getTime()) {
    throw new Error('The next follow-up must be scheduled in the future.');
  }

  validateWorkingWindow(scheduledAt, policy);

  if (policy.maxHoursBetweenFollowUps) {
    const diffHours =
      (scheduledAt.getTime() - referenceDate.getTime()) / (60 * 60 * 1000);
    if (diffHours > policy.maxHoursBetweenFollowUps) {
      throw new Error(
        `The next follow-up must be scheduled within ${policy.maxHoursBetweenFollowUps} hours.`
      );
    }
  }

  return {
    policy,
    scheduledAt,
  };
};

module.exports = {
  mergeDateAndTime,
  requiresNextFollowUp,
  resolvePolicy,
  validateNextFollowUpSchedule,
  validateWorkingWindow,
};
