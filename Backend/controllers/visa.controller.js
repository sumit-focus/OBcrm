const VisaApplication = require('../models/VisaApplication');
const VisaRule = require('../models/VisaRule');
const visaService = require('../services/VisaApplicationService');
const { sendSuccess, sendError } = require('../utils/responseHandler');

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ─── Visa Rules ───────────────────────────────────────────────────────────────

exports.getVisaRules = asyncHandler(async (req, res) => {
  const { countryCode, active } = req.query;
  const filter = {};
  if (countryCode) filter.countryCode = countryCode.toUpperCase();
  if (active !== undefined) filter.isActive = active === 'true';

  const rules = await VisaRule.find(filter).sort({ country: 1 }).lean();
  sendSuccess(res, 200, 'Visa rules fetched', { rules });
});

exports.createVisaRule = asyncHandler(async (req, res) => {
  const rule = await VisaRule.create(req.body);
  sendSuccess(res, 201, 'Visa rule created', { rule });
});

exports.getVisaRuleById = asyncHandler(async (req, res) => {
  const rule = await VisaRule.findById(req.params.id);
  if (!rule) return sendError(res, 404, 'Visa rule not found');
  sendSuccess(res, 200, 'Visa rule fetched', { rule });
});

exports.updateVisaRule = asyncHandler(async (req, res) => {
  const rule = await VisaRule.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!rule) return sendError(res, 404, 'Visa rule not found');
  sendSuccess(res, 200, 'Visa rule updated', { rule });
});

exports.deleteVisaRule = asyncHandler(async (req, res) => {
  const rule = await VisaRule.findByIdAndDelete(req.params.id);
  if (!rule) return sendError(res, 404, 'Visa rule not found');
  sendSuccess(res, 200, 'Visa rule deleted');
});

exports.getVisaRuleByCountry = asyncHandler(async (req, res) => {
  const rule = await VisaRule.findOne({
    countryCode: req.params.countryCode.toUpperCase(),
    isActive: true,
  });
  if (!rule)
    return sendError(res, 404, `No active visa rule for country ${req.params.countryCode}`);
  sendSuccess(res, 200, 'Visa rule fetched', { rule });
});

// ─── Visa Applications ────────────────────────────────────────────────────────

exports.getVisaApplications = asyncHandler(async (req, res) => {
  const result = await visaService.getApplications(req.companyId, req.query);
  sendSuccess(res, 200, 'Visa applications fetched', result);
});

exports.createVisaApplication = asyncHandler(async (req, res) => {
  const data = { ...req.body, companyId: req.companyId };
  const visa = await visaService.createApplication(data, req.user?._id);
  sendSuccess(res, 201, 'Visa application created', { visa });
});

exports.getVisaApplicationById = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId })
    .populate('counsellor', 'name email')
    .populate('lead', 'firstName lastName email phone')
    .populate('student', 'name email phone')
    .populate('timeline.performedBy', 'name');

  if (!visa) return sendError(res, 404, 'Visa application not found');
  sendSuccess(res, 200, 'Visa application fetched', { visa });
});

exports.updateVisaApplication = asyncHandler(async (req, res) => {
  // Prevent mass assignment by picking allowed fields
  const allowedFields = [
    'destinationCountry',
    'destinationCountryCode',
    'visaType',
    'currentStage',
    'status',
    'counsellor',
    'universityName',
    'courseName',
    'studyLevel',
    'intakeDate',
    'courseStartDate',
    'courseDuration',
    'applicantSnapshot'
  ];
  
  const updateData = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) updateData[field] = req.body[field];
  });

  const visa = await visaService.updateApplication(req.params.id, req.companyId, updateData, req.user?._id);
  sendSuccess(res, 200, 'Visa application updated', { visa });
});

exports.deleteVisaApplication = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOneAndDelete({
    _id: req.params.id,
    companyId: req.companyId,
  });
  if (!visa) return sendError(res, 404, 'Visa application not found');
  sendSuccess(res, 200, 'Visa application deleted');
});

// ─── Workflow Actions ─────────────────────────────────────────────────────────

exports.generateWorkflow = asyncHandler(async (req, res) => {
  const visa = await visaService.generateWorkflow(req.params.id, req.companyId, req.user?._id);
  sendSuccess(res, 200, 'Workflow generated', { visa });
});

exports.updateStage = asyncHandler(async (req, res) => {
  const { stage, notes } = req.body;
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');

  const prevStage = visa.currentStage;
  visa.currentStage = stage;
  if (notes) visa.notes.push({ content: notes, createdBy: req.user?._id });

  visaService.addTimeline(visa, 'stage_updated', `Stage changed from ${prevStage} to ${stage}`, req.user?._id, {
    from: prevStage,
    to: stage,
  });
  await visa.save();
  await visaService.logActivity(
    req.companyId,
    visa._id,
    'stage_updated',
    `Stage updated to ${stage}`,
    req.user?._id
  );

  sendSuccess(res, 200, 'Stage updated', { visa });
});

exports.submitApplication = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');

  visa.currentStage = 'submitted';
  visaService.addTimeline(visa, 'submitted', 'Visa application submitted to embassy', req.user?._id);
  await visa.save();

  sendSuccess(res, 200, 'Application submitted', { visa });
});

exports.approveVisa = asyncHandler(async (req, res) => {
  const { validFrom, validTo } = req.body;
  // Atomic transition: only flip to approved if no decision has already been recorded.
  // This prevents two concurrent decisions from clobbering each other.
  const decisionPayload = {
    decision: 'approved',
    decisionDate: new Date(),
    visaValidFrom: validFrom ? new Date(validFrom) : null,
    visaValidTo: validTo ? new Date(validTo) : null,
    recordedBy: req.user?._id,
    recordedAt: new Date(),
  };

  const visa = await VisaApplication.findOneAndUpdate(
    {
      _id: req.params.id,
      companyId: req.companyId,
      $or: [{ 'decision.decision': { $exists: false } }, { 'decision.decision': null }, { 'decision.decision': '' }],
    },
    {
      $set: {
        currentStage: 'approved',
        status: 'completed',
        decision: decisionPayload,
      },
    },
    { new: true }
  );

  if (!visa) {
    const existing = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId }).select('_id decision').lean();
    if (!existing) return sendError(res, 404, 'Visa application not found');
    return sendError(res, 409, 'Visa decision has already been recorded');
  }

  visaService.addTimeline(visa, 'approved', 'Visa approved! 🎉', req.user?._id, { validFrom, validTo });
  await visa.save();
  await visaService.logActivity(
    req.companyId,
    visa._id,
    'approved',
    'Visa application approved',
    req.user?._id
  );

  sendSuccess(res, 200, 'Visa approved', { visa });
});

exports.rejectVisa = asyncHandler(async (req, res) => {
  const { rejectionReason, rejectionCategory, appealDeadline } = req.body;
  const decisionPayload = {
    decision: 'rejected',
    decisionDate: new Date(),
    rejectionReason,
    rejectionCategory,
    appealDeadline: appealDeadline ? new Date(appealDeadline) : null,
    recordedBy: req.user?._id,
    recordedAt: new Date(),
  };

  const visa = await VisaApplication.findOneAndUpdate(
    {
      _id: req.params.id,
      companyId: req.companyId,
      $or: [{ 'decision.decision': { $exists: false } }, { 'decision.decision': null }, { 'decision.decision': '' }],
    },
    {
      $set: {
        currentStage: 'rejected',
        decision: decisionPayload,
      },
    },
    { new: true }
  );

  if (!visa) {
    const existing = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId }).select('_id decision').lean();
    if (!existing) return sendError(res, 404, 'Visa application not found');
    return sendError(res, 409, 'Visa decision has already been recorded');
  }

  visaService.addTimeline(visa, 'rejected', `Visa rejected: ${rejectionReason}`, req.user?._id);
  await visa.save();
  await visaService.logActivity(
    req.companyId,
    visa._id,
    'rejected',
    'Visa application rejected',
    req.user?._id
  );

  sendSuccess(res, 200, 'Visa rejection recorded', { visa });
});

exports.requestAdditionalDocs = asyncHandler(async (req, res) => {
  const { reason, documentsRequired } = req.body;
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');

  const prevStage = visa.currentStage;
  visa.currentStage = 'additional_docs_requested';
  
  if (reason) {
    visa.notes.push({ content: `Additional documents requested: ${reason}`, createdBy: req.user?._id });
  }

  visaService.addTimeline(visa, 'additional_docs_requested', reason || 'Additional documents requested', req.user?._id, {
    from: prevStage,
    to: 'additional_docs_requested',
    documentsRequired: documentsRequired || [],
  });
  
  await visa.save();
  
  await visaService.logActivity(
    req.companyId,
    visa._id,
    'additional_docs_requested',
    `Additional documents requested for visa ${visa.visaId || visa._id}`,
    req.user?._id
  );

  sendSuccess(res, 200, 'Additional documents requested successfully', { visa });
});

// ─── Checklist ────────────────────────────────────────────────────────────────

exports.getChecklist = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({
    _id: req.params.id,
    companyId: req.companyId,
  }).select('generatedChecklist visaId destinationCountry');
  if (!visa) return sendError(res, 404, 'Visa application not found');
  sendSuccess(res, 200, 'Checklist fetched', {
    checklist: visa.generatedChecklist,
    visaId: visa.visaId,
  });
});

exports.updateChecklistItem = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');

  const item = visa.generatedChecklist.id(req.params.itemId);
  if (!item) return sendError(res, 404, 'Checklist item not found');

  const allowedChecklistFields = ['status', 'comments', 'documentOwner', 'expiryDate'];
  allowedChecklistFields.forEach((field) => {
    if (req.body[field] !== undefined) item[field] = req.body[field];
  });

  item.isMissing = item.status === 'pending';
  await visa.save();

  sendSuccess(res, 200, 'Checklist item updated', { item });
});

// ─── Financial Assessment ─────────────────────────────────────────────────────

exports.getFinancialAssessment = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({
    _id: req.params.id,
    companyId: req.companyId,
  }).select('financialAssessment visaId destinationCountry');
  if (!visa) return sendError(res, 404, 'Visa application not found');
  sendSuccess(res, 200, 'Financial assessment fetched', {
    financialAssessment: visa.financialAssessment,
  });
});

exports.saveFinancialAssessment = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');

  // WHITELIST for financial assessment to avoid escalation
  const allowedFAFields = [
    'requiredAmount',
    'currency',
    'availableFunds',
    'tuitionDepositPaid',
    'tuitionDepositAmount',
    'sponsorDetails',
    'sourceOfFunds',
    'bankStatements',
    'gicAmount',
    'blockedAccountAmount',
    'oshcStatus',
    'ihsAmount'
  ];

  allowedFAFields.forEach((field) => {
    if (req.body[field] !== undefined) visa.financialAssessment[field] = req.body[field];
  });

  visa.financialAssessment.assessedBy = req.user?._id;
  visa.financialAssessment.assessedAt = new Date();
  visaService.addTimeline(visa, 'financial_assessment_updated', 'Financial assessment updated', req.user?._id);
  await visa.save();

  sendSuccess(res, 200, 'Financial assessment saved', {
    financialAssessment: visa.financialAssessment,
  });
});

exports.recalculateFinancial = asyncHandler(async (req, res) => {
  const fa = await visaService.recalculateFinancial(req.params.id, req.companyId, req.user?._id);
  sendSuccess(res, 200, 'Financial assessment recalculated', { financialAssessment: fa });
});

// ─── Risk Assessment ──────────────────────────────────────────────────────────

exports.runRiskAssessment = asyncHandler(async (req, res) => {
  const riskAssessment = await visaService.runRiskAssessment(req.params.id, req.companyId, req.body, req.user?._id);
  sendSuccess(res, 200, 'Risk assessment complete', { riskAssessment });
});

// ─── Email AI Tracking (New) ──────────────────────────────────────────────────

const visaEmailService = require('../services/VisaEmailService');

exports.syncVisaEmails = asyncHandler(async (req, res) => {
  // Placeholder for real email sync (IMAP/Gmail API)
  // For now, expects email data in body
  const { emails } = req.body;
  const results = [];
  
  for (const emailData of emails || []) {
    try {
      const emailLog = await visaEmailService.linkEmailToVisa(req.params.id, req.companyId, emailData, req.user._id);
      results.push(emailLog);
    } catch (error) {
      results.push({ error: error.message, emailData });
    }
  }
  
  sendSuccess(res, 200, 'Emails synced', { results });
});

exports.processVisaEmailSignals = asyncHandler(async (req, res) => {
  const { emailId, override } = req.body;
  const result = await visaEmailService.applyVisaEmailOutcome(
    req.params.id, 
    req.companyId, 
    emailId, 
    req.user._id, 
    override || false
  );
  sendSuccess(res, 200, 'Email signal processed', result);
});

exports.linkEmailToVisaCase = asyncHandler(async (req, res) => {
  const emailData = req.body;
  const emailLog = await visaEmailService.linkEmailToVisa(req.params.id, req.companyId, emailData, req.user._id);
  sendSuccess(res, 201, 'Email linked to visa', { emailLog });
});

exports.getVisaTimeline = asyncHandler(async (req, res) => {
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId })
    .populate('timeline.performedBy', 'name email');
  if (!visa) return sendError(res, 404, 'Visa not found');
  
  const emails = await visaEmailService.getEmailsForVisa(req.params.id, req.companyId);
  
  sendSuccess(res, 200, 'Visa timeline', {
    timeline: visa.timeline,
    emails,
    currentStage: visa.currentStage,
    sourceOfUpdate: visa.sourceOfUpdate,
    aiConfidenceScore: visa.aiConfidenceScore,
  });
});

exports.manualStatusOverride = asyncHandler(async (req, res) => {
  const { stage, reason } = req.body;
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa not found');
  
  const prevStage = visa.currentStage;
  visa.currentStage = stage;
  visa.sourceOfUpdate = 'admin_override';
  if (reason) {
    visa.notes.push({ content: `Manual override to ${stage}: ${reason}`, createdBy: req.user._id });
  }
  
  visaService.addTimeline(visa, 'manual_override', `Admin override: ${prevStage} → ${stage}`, req.user._id);
  await visa.save();
  
  sendSuccess(res, 200, 'Status overridden', { visa });
});

// ─── Dashboard Analytics ──────────────────────────────────────────────────────

exports.getVisaDashboard = asyncHandler(async (req, res) => {
  const companyId = req.companyId;
  const companyObjectId = new (require('mongoose').Types.ObjectId)(companyId);

  const [totalApplications, byCountry, byStage, approvedCount, rejectedCount] = await Promise.all([
    VisaApplication.countDocuments({ companyId }),
    VisaApplication.aggregate([
      { $match: { companyId: companyObjectId } },
      {
        $group: {
          _id: '$destinationCountryCode',
          count: { $sum: 1 },
          country: { $first: '$destinationCountry' },
        },
      },
    ]).catch(() => []),
    VisaApplication.aggregate([
      { $match: { companyId: companyObjectId } },
      { $group: { _id: '$currentStage', count: { $sum: 1 } } },
    ]).catch(() => []),
    VisaApplication.countDocuments({ companyId, currentStage: 'approved' }),
    VisaApplication.countDocuments({ companyId, currentStage: 'rejected' }),
  ]);

  const approvalRate =
    totalApplications > 0 ? Math.round((approvedCount / totalApplications) * 100) : 0;

  sendSuccess(res, 200, 'Visa dashboard fetched', {
    totalApplications,
    approvedCount,
    rejectedCount,
    approvalRate,
    byCountry,
    byStage,
  });
});

exports.appealVisa = asyncHandler(async (req, res) => {
  const { reason, deadline, notes } = req.body;
  if (!reason) return sendError(res, 400, 'Appeal reason is required');

  // Atomic transition: only allow appeal when the application is currently rejected.
  const visa = await VisaApplication.findOneAndUpdate(
    {
      _id: req.params.id,
      companyId: req.companyId,
      'decision.decision': 'rejected',
    },
    {
      $set: {
        currentStage: 'appeal_in_progress',
        'decision.appealStatus': 'pending',
        'decision.appealReason': String(reason).slice(0, 1000),
        'decision.appealDeadline': deadline ? new Date(deadline) : null,
        'decision.appealedAt': new Date(),
        'decision.appealedBy': req.user?._id,
      },
    },
    { new: true }
  );

  if (!visa) {
    const existing = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId }).select('_id decision').lean();
    if (!existing) return sendError(res, 404, 'Visa application not found');
    return sendError(res, 409, 'Only rejected applications can be appealed');
  }

  if (notes) {
    visa.notes.push({ content: `Appeal filed: ${notes}`, createdBy: req.user?._id });
  }
  visaService.addTimeline(visa, 'appeal_in_progress', `Appeal submitted: ${reason}`, req.user?._id, { deadline });
  await visa.save();
  await visaService.logActivity(req.companyId, visa._id, 'appeal_submitted', 'Visa appeal submitted', req.user?._id);

  sendSuccess(res, 200, 'Visa appeal submitted', { visa });
});

exports.completePredeparture = asyncHandler(async (req, res) => {
  const { notes } = req.body;
  const visa = await VisaApplication.findOneAndUpdate(
    {
      _id: req.params.id,
      companyId: req.companyId,
      'decision.decision': 'approved',
    },
    {
      $set: {
        currentStage: 'pre_departure_complete',
        status: 'completed',
        preDepartureCompletedAt: new Date(),
        preDepartureCompletedBy: req.user?._id,
      },
    },
    { new: true }
  );

  if (!visa) {
    const existing = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId }).select('_id decision').lean();
    if (!existing) return sendError(res, 404, 'Visa application not found');
    return sendError(res, 409, 'Pre-departure can only be completed for approved applications');
  }

  visaService.addTimeline(
    visa,
    'pre_departure_complete',
    notes ? `Pre-departure completed: ${notes}` : 'Pre-departure handoff completed',
    req.user?._id
  );
  await visa.save();
  await visaService.logActivity(
    req.companyId,
    visa._id,
    'pre_departure_completed',
    'Pre-departure handoff complete',
    req.user?._id
  );

  sendSuccess(res, 200, 'Pre-departure marked complete', { visa });
});

exports.addChecklistItem = asyncHandler(async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

exports.verifyChecklistItem = asyncHandler(async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

exports.rejectChecklistItem = asyncHandler(async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

exports.scheduleInterview = asyncHandler(async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

exports.completeInterview = asyncHandler(async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

exports.scheduleBiometrics = asyncHandler(async (req, res) => {
  const { scheduledAt, location, notes } = req.body;
  if (!scheduledAt) return sendError(res, 400, 'Biometrics appointment date is required');

  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');

  visa.currentStage = 'biometrics_scheduled';
  visa.biometrics = {
    ...(visa.biometrics ? (visa.biometrics.toObject?.() || visa.biometrics) : {}),
    scheduledAt: new Date(scheduledAt),
    location: location ? String(location).slice(0, 240) : '',
    completed: false,
    scheduledBy: req.user?._id,
  };

  visaService.addTimeline(visa, 'biometrics_scheduled', `Biometrics scheduled for ${new Date(scheduledAt).toISOString()}`, req.user?._id, { location });
  if (notes) {
    visa.notes.push({ content: `Biometrics: ${notes}`, createdBy: req.user?._id });
  }
  await visa.save();
  await visaService.logActivity(req.companyId, visa._id, 'biometrics_scheduled', 'Biometrics appointment scheduled', req.user?._id);

  sendSuccess(res, 200, 'Biometrics scheduled', { visa });
});

exports.completeBiometrics = asyncHandler(async (req, res) => {
  const { notes } = req.body;
  const visa = await VisaApplication.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!visa) return sendError(res, 404, 'Visa application not found');
  if (!visa.biometrics?.scheduledAt) {
    return sendError(res, 409, 'Schedule biometrics before marking them complete');
  }

  visa.currentStage = 'biometrics_done';
  visa.biometrics = {
    ...(visa.biometrics.toObject?.() || visa.biometrics),
    completed: true,
    completedAt: new Date(),
    completedBy: req.user?._id,
  };

  visaService.addTimeline(visa, 'biometrics_done', 'Biometrics completed', req.user?._id);
  if (notes) {
    visa.notes.push({ content: `Biometrics complete: ${notes}`, createdBy: req.user?._id });
  }
  await visa.save();
  await visaService.logActivity(req.companyId, visa._id, 'biometrics_completed', 'Biometrics completed', req.user?._id);

  sendSuccess(res, 200, 'Biometrics completed', { visa });
});
