const VisaApplication = require('../models/VisaApplication');
const VisaRule = require('../models/VisaRule');
const Activity = require('../models/Activity');
const { generateVisaWorkflow } = require('../utils/visaWorkflowGenerator');
const { assessVisaRisk } = require('../utils/visaRiskAssessment');

class VisaApplicationService {
  async logActivity(companyId, entityId, action, description, userId, meta = {}) {
    try {
      await Activity.create({
        companyId,
        module: 'visa',
        entityType: 'visa_application',
        entityId,
        action,
        description,
        performedBy: userId,
        metadata: meta,
      });
    } catch (e) {
      console.error('Activity log error:', e.message);
    }
  }

  addTimeline(visa, action, description, userId, meta = {}) {
    visa.timeline.push({
      stage: visa.currentStage,
      action,
      description,
      performedBy: userId,
      metadata: meta,
    });
  }

  async getApplications(companyId, query = {}) {
    const {
      page = 1,
      limit = 20,
      currentStage,
      destinationCountryCode,
      status,
      counsellor,
      search,
    } = query;

    const filter = { companyId };
    if (currentStage) filter.currentStage = currentStage;
    if (destinationCountryCode) filter.destinationCountryCode = destinationCountryCode.toUpperCase();
    if (status) filter.status = status;
    if (counsellor) filter.counsellor = counsellor;
    if (search) {
      filter.$or = [
        { destinationCountry: { $regex: search, $options: 'i' } },
        { visaId: { $regex: search, $options: 'i' } },
        { 'applicantSnapshot.firstName': { $regex: search, $options: 'i' } },
        { universityName: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [applications, total] = await Promise.all([
      VisaApplication.find(filter)
        .select('-generatedChecklist -timeline -notes')
        .populate('counsellor', 'name email')
        .populate('lead', 'firstName lastName email phone')
        .populate('student', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      VisaApplication.countDocuments(filter),
    ]);

    return {
      applications,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    };
  }

  async createApplication(data, userId) {
    const visa = await VisaApplication.create({ ...data, counsellor: data.counsellor || userId });
    this.addTimeline(visa, 'created', 'Visa application created', userId);
    await visa.save();
    
    await this.logActivity(
      data.companyId,
      visa._id,
      'created',
      `Visa application ${visa.visaId} created`,
      userId
    );
    
    return visa;
  }

  async updateApplication(id, companyId, data, userId) {
    const visa = await VisaApplication.findOne({ _id: id, companyId });
    if (!visa) throw new Error('Visa application not found');

    Object.assign(visa, data);
    this.addTimeline(visa, 'updated', 'Visa application updated', userId);
    await visa.save();
    
    return visa;
  }

  async generateWorkflow(id, companyId, userId) {
    const visa = await VisaApplication.findOne({ _id: id, companyId });
    if (!visa) throw new Error('Visa application not found');

    const countryCode = visa.destinationCountryCode?.toUpperCase();
    const rule = await VisaRule.findOne({ countryCode, isActive: true });
    if (!rule) throw new Error(`No visa rule found for country ${countryCode}`);

    const workflowData = generateVisaWorkflow(visa, rule);
    Object.assign(visa, workflowData);

    this.addTimeline(
      visa,
      'workflow_generated',
      `Workflow generated for ${visa.destinationCountry}`,
      userId,
      { countryCode }
    );
    await visa.save();
    
    await this.logActivity(
      companyId,
      visa._id,
      'workflow_generated',
      'Workflow generated',
      userId
    );

    return visa;
  }

  async runRiskAssessment(id, companyId, assessmentData, userId) {
    const visa = await VisaApplication.findOne({ _id: id, companyId });
    if (!visa) throw new Error('Visa application not found');

    const checklistTotal = visa.generatedChecklist.length;
    const checklistDone = visa.generatedChecklist.filter((i) => i.status === 'verified').length;
    const docCompletionRate =
      checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0;

    const fa = visa.financialAssessment || {};
    const financialStrength =
      fa.requiredAmount > 0
        ? Math.min(100, Math.round((fa.availableFunds / fa.requiredAmount) * 100))
        : 50;

    const {
      academicGPA = 2.5,
      englishTestType = 'none',
      englishScore = 0,
      gapYears = 0,
      refusalCount = 0,
      hasVisaHistory = false,
      mockInterviewScore = 5,
    } = assessmentData;

    const result = assessVisaRisk({
      academicGPA,
      englishTestType,
      englishScore,
      destinationCountry: visa.destinationCountryCode,
      financialStrength,
      gapYears,
      refusalCount,
      hasVisaHistory,
      docCompletionRate,
      mockInterviewScore: visa.interview?.mockInterviewScore || mockInterviewScore,
      ruleSnapshot: visa.ruleSnapshot,
    });

    visa.riskAssessment = {
      ...result,
      assessedAt: new Date(),
      assessedBy: userId,
    };

    this.addTimeline(
      visa,
      'risk_assessed',
      `Risk assessment: ${result.riskCategory} (${result.visaSuccessProbability}%)`,
      userId
    );
    await visa.save();

    return visa.riskAssessment;
  }

  async recalculateFinancial(id, companyId, userId) {
    const visa = await VisaApplication.findOne({ _id: id, companyId });
    if (!visa) throw new Error('Visa application not found');

    const fa = visa.financialAssessment;
    const available = fa.availableFunds || 0;
    const required = fa.requiredAmount || 0;
    const ratio = required > 0 ? available / required : 1;

    const riskFlags = [];
    if (ratio < 0.5) riskFlags.push('Available funds < 50% of required');
    if (!fa.sponsorDetails?.name) riskFlags.push('No sponsor details provided');
    if (!fa.sourceOfFunds?.length) riskFlags.push('No source of funds documented');

    let recommendation;
    if (ratio >= 1.5) recommendation = 'strong';
    else if (ratio >= 1.0) recommendation = 'adequate';
    else if (ratio >= 0.75) recommendation = 'borderline';
    else recommendation = 'insufficient';

    fa.riskFlags = riskFlags;
    fa.recommendationResult = recommendation;
    fa.affordabilitySummary = `Available ${available} vs Required ${required} ${fa.currency} — ${recommendation.toUpperCase()}`;
    fa.assessedBy = userId;
    fa.assessedAt = new Date();

    await visa.save();
    return fa;
  }
}

module.exports = new VisaApplicationService();
