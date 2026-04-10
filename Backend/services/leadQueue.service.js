const normalizeKey = (value = '') =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

const startOfDay = (date = new Date()) => {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
};

const endOfDay = (date = new Date()) => {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
};

const OPEN_LEAD_CLAUSE = {
  isConverted: { $ne: true },
  convertedToStudent: { $ne: true },
  isLost: { $ne: true },
  isColdLead: { $ne: true },
  stage: { $nin: ['enrolled', 'lost', 'cold'] },
  status: { $nin: ['enrolled', 'lost', 'cold'] },
  pipelineStage: { $nin: ['enrolled', 'lost', 'cold'] },
};

const UNASSIGNED_CLAUSE = {
  $and: [
    {
      $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }],
    },
    {
      $or: [{ assignedCounsellor: null }, { assignedCounsellor: { $exists: false } }],
    },
    {
      $or: [{ primaryAssigneeId: null }, { primaryAssigneeId: { $exists: false } }],
    },
  ],
};

const ASSIGNED_CLAUSE = {
  $or: [
    { assignedTo: { $exists: true, $ne: null } },
    { assignedCounsellor: { $exists: true, $ne: null } },
    { primaryAssigneeId: { $exists: true, $ne: null } },
  ],
};

const INTERESTED_STAGE_KEYS = [
  'qualified',
  'counselling_scheduled',
  'counselling_done',
  'application_started',
  'application_submitted',
  'offer_received',
  'visa_applied',
];

const QUEUE_DEFINITIONS = [
  {
    key: 'new_leads',
    label: 'New Leads',
    description: 'Fresh intake waiting for the first operational move.',
    tone: 'new',
  },
  {
    key: 'unassigned_leads',
    label: 'Unassigned Leads',
    description: 'Leads without an active owner.',
    tone: 'pending',
  },
  {
    key: 'assigned_leads',
    label: 'Assigned Leads',
    description: 'Owned leads currently in motion.',
    tone: 'contacted',
  },
  {
    key: 'follow_ups_today',
    label: 'Follow-Ups Today',
    description: 'Leads whose next follow-up lands today.',
    tone: 'due_today',
  },
  {
    key: 'overdue_follow_ups',
    label: 'Overdue Follow-Ups',
    description: 'Leads whose next follow-up is overdue.',
    tone: 'overdue',
  },
  {
    key: 'interested_leads',
    label: 'Interested Leads',
    description: 'Qualified or high-intent leads moving toward application.',
    tone: 'qualified',
  },
  {
    key: 'documents_pending',
    label: 'Documents Pending',
    description: 'Leads blocked on document collection.',
    tone: 'documents_pending',
  },
  {
    key: 'student_converted',
    label: 'Student Converted',
    description: 'Leads already converted into student records.',
    tone: 'converted',
  },
  {
    key: 'cold_leads',
    label: 'Cold Leads',
    description: 'Leads intentionally parked for later reactivation.',
    tone: 'cold',
  },
  {
    key: 'lost_leads',
    label: 'Lost Leads',
    description: 'Leads closed out as lost.',
    tone: 'lost',
  },
];

const getOperationalQueues = () => QUEUE_DEFINITIONS.map((queue) => ({ ...queue }));

const buildNextFollowUpRangeClause = (filter) => ({
  $or: [{ nextFollowUpAt: filter }, { nextFollowUp: filter }, { nextFollowupAt: filter }],
});

const buildStageMatchClause = (stageKey) => ({
  $or: [{ stage: stageKey }, { status: stageKey }, { pipelineStage: stageKey }],
});

const buildLeadQueueClause = (queueKey, now = new Date()) => {
  const normalizedQueue = normalizeKey(queueKey);
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);

  switch (normalizedQueue) {
  case 'new_leads':
    return {
      ...OPEN_LEAD_CLAUSE,
      ...buildStageMatchClause('new'),
    };
  case 'unassigned_leads':
    return {
      ...OPEN_LEAD_CLAUSE,
      ...UNASSIGNED_CLAUSE,
    };
  case 'assigned_leads':
    return {
      ...OPEN_LEAD_CLAUSE,
      ...ASSIGNED_CLAUSE,
    };
  case 'follow_ups_today':
    return {
      ...OPEN_LEAD_CLAUSE,
      ...buildNextFollowUpRangeClause({ $gte: dayStart, $lte: dayEnd }),
    };
  case 'overdue_follow_ups':
    return {
      ...OPEN_LEAD_CLAUSE,
      ...buildNextFollowUpRangeClause({ $lt: now }),
    };
  case 'interested_leads':
    return {
      ...OPEN_LEAD_CLAUSE,
      $or: [
        { isHot: true },
        { stage: { $in: INTERESTED_STAGE_KEYS } },
        { status: { $in: INTERESTED_STAGE_KEYS } },
        { pipelineStage: { $in: INTERESTED_STAGE_KEYS } },
      ],
    };
  case 'documents_pending':
    return {
      ...OPEN_LEAD_CLAUSE,
      ...buildStageMatchClause('documents_pending'),
    };
  case 'student_converted':
    return {
      $or: [
        { isConverted: true },
        { convertedToStudent: true },
        { studentId: { $exists: true, $ne: null } },
        { stage: 'enrolled' },
        { status: 'enrolled' },
        { pipelineStage: 'enrolled' },
      ],
    };
  case 'cold_leads':
    return {
      $or: [{ isColdLead: true }, { stage: 'cold' }, { status: 'cold' }, { pipelineStage: 'cold' }],
    };
  case 'lost_leads':
    return {
      $or: [
        { isLost: true },
        { stage: 'lost' },
        { status: 'lost' },
        { pipelineStage: 'lost' },
        { lostReasonId: { $exists: true, $ne: null } },
        { lostReasonLabel: { $exists: true, $ne: '' } },
      ],
    };
  default:
    return {};
  }
};

module.exports = {
  buildLeadQueueClause,
  getOperationalQueues,
};
