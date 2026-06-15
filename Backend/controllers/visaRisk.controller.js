const VisaApplication = require('../models/VisaApplication');
const { sendSuccess, sendError } = require('../utils/responseHandler');

const categorize = (score) => {
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
};

// GET /visa-applications/:id/risk
exports.getRiskAssessment = async (req, res) => {
  try {
    const app = await VisaApplication.findOne({
      _id: req.params.id,
      companyId: req.companyId,
    });
    if (!app) return sendError(res, 404, 'Visa application not found');

    const factors = [];
    let riskScore = 0;
    if (app.hasPreviousVisaRejection) {
      riskScore += 30;
      factors.push({ key: 'previous_rejection', label: 'Previous visa rejection', weight: 30 });
    }
    if (app.gapInStudies) {
      riskScore += 20;
      factors.push({ key: 'study_gap', label: 'Gap in studies', weight: 20 });
    }
    if (app.financialIssues) {
      riskScore += 25;
      factors.push({ key: 'financial', label: 'Financial concerns flagged', weight: 25 });
    }

    const riskCategory = categorize(riskScore);

    return sendSuccess(res, 200, 'Risk assessment calculated', {
      riskScore,
      riskCategory,
      factors,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to calculate risk', error.message);
  }
};
