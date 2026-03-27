const { getCountryWorkflow } = require('./countryWorkflow.service');
const {
  formatSlotHint,
  getNearestValidFollowUpSlot,
  isWithinWorkingWindow,
  mergeDateAndTime,
  normalizeTimeValue,
  normalizeWorkingDays,
  resolveWorkingSchedule,
  toMinutes,
} = require('./workingSchedule.service');

const TERMINAL_OUTCOMES = new Set([
  'converted_to_student',
  'converted_to_client',
  'closed_not_interested',
  'closed_lost',
  'cold',
  'lead_cold',
  'closed',
  'lost',
  'rejected',
  'not_interested',
  'workflow_stopped',
  'manual_stop',
]);

const normalizeOutcomeType = (value = '') => String(value || '').trim().toLowerCase();

const buildSchedulingError = (message, suggestedAt = null) => {
  const error = new Error(
    suggestedAt
      ? `${message} Suggested next slot: ${formatSlotHint(suggestedAt)}`
      : message
  );
  error.suggestedAt = suggestedAt || null;
  return error;
};

const validateWorkingWindow = (scheduledAt, policy = {}, referenceDate = new Date()) => {
  if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
    throw new Error('A valid follow-up date and time is required.');
  }

  const suggestion = getNearestValidFollowUpSlot(scheduledAt, policy, {
    minDate: referenceDate,
  });

  const workingDays = normalizeWorkingDays(policy.workingDays);
  if (workingDays.length && !workingDays.includes(scheduledAt.getDay())) {
    throw buildSchedulingError(
      'Follow-up scheduling is blocked outside configured working days.',
      suggestion
    );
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
    throw buildSchedulingError(
      'Follow-up scheduling is blocked outside configured working hours.',
      suggestion
    );
  }
};

const resolvePolicy = async ({ companyId, branchId = null, preferredCountries = [] }) => {
  const normalizedCountries = Array.isArray(preferredCountries)
    ? preferredCountries.filter(Boolean)
    : [preferredCountries].filter(Boolean);

  const [workingSchedule, workflow] = await Promise.all([
    resolveWorkingSchedule({ companyId, branchId }),
    normalizedCountries.length ? getCountryWorkflow(companyId, normalizedCountries[0]) : null,
  ]);

  return {
    maxHoursBetweenFollowUps:
      Number(
        workflow?.followUpRules?.recurringHours ||
          workingSchedule?.metadata?.maxHoursBetweenFollowUps ||
          0
      ) || null,
    workingDays: normalizeWorkingDays(workingSchedule?.workingDays),
    workingHoursStart: normalizeTimeValue(workingSchedule?.startHour),
    workingHoursEnd: normalizeTimeValue(workingSchedule?.endHour),
    slotInterval: Number(workingSchedule?.slotInterval || 30),
    timezone: workingSchedule?.timezone || 'UTC',
    reminderLeadMinutes: Number(workingSchedule?.reminderLeadMinutes || 60),
    reminderFrequencyMinutes: Number(workingSchedule?.reminderFrequencyMinutes || 180),
    escalationAfterMinutes: Number(workingSchedule?.escalationAfterMinutes || 1440),
    mandatoryNextFollowUp: workingSchedule?.mandatoryNextFollowUp !== false,
    allowBranchOverrides: workingSchedule?.allowBranchOverrides === true,
    escalationRoleKeys: workingSchedule?.escalationRoleKeys || [],
    escalationUserIds: workingSchedule?.escalationUserIds || [],
    resolvedSchedule: workingSchedule,
  };
};

const requiresNextFollowUp = (outcomeType = '') =>
  !TERMINAL_OUTCOMES.has(normalizeOutcomeType(outcomeType));

const validateNextFollowUpSchedule = async ({
  companyId,
  branchId = null,
  preferredCountries = [],
  outcomeType,
  nextFollowUpDate,
  followUpTime,
  referenceDate = new Date(),
}) => {
  const policy = await resolvePolicy({ companyId, branchId, preferredCountries });
  const normalizedOutcome = normalizeOutcomeType(outcomeType);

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
    throw buildSchedulingError(
      'The next follow-up must be scheduled in the future.',
      getNearestValidFollowUpSlot(
        new Date(referenceDate.getTime() + policy.slotInterval * 60 * 1000),
        policy,
        { minDate: referenceDate }
      )
    );
  }

  if (!isWithinWorkingWindow(scheduledAt, policy)) {
    validateWorkingWindow(scheduledAt, policy, referenceDate);
  }

  if (policy.maxHoursBetweenFollowUps) {
    const diffHours =
      (scheduledAt.getTime() - referenceDate.getTime()) / (60 * 60 * 1000);
    if (diffHours > policy.maxHoursBetweenFollowUps) {
      throw buildSchedulingError(
        `The next follow-up must be scheduled within ${policy.maxHoursBetweenFollowUps} hours.`,
        getNearestValidFollowUpSlot(
          new Date(referenceDate.getTime() + policy.maxHoursBetweenFollowUps * 60 * 60 * 1000),
          policy,
          { minDate: referenceDate }
        )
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
  normalizeOutcomeType,
  requiresNextFollowUp,
  resolvePolicy,
  validateNextFollowUpSchedule,
  validateWorkingWindow,
};
