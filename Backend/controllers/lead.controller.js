const mongoose = require('mongoose');
const Lead = require('../models/Lead');

/**
 * Create a new lead
 * POST /api/leads
 */
exports.createLead = async (req, res) => {
  try {
    const { name, email, status } = req.body;
    const companyId = req.companyId; // Extracted by tenant middleware

    const lead = new Lead({
      name,
      email,
      status: status || 'New',
      companyId
    });

    await lead.save();
    res.status(201).json(lead);
  } catch (error) {
    // Returning format expected by LeadForm.tsx error handler
    res.status(400).json({ message: error.message || 'Failed to create lead' });
  }
};

/**
 * Update an existing lead
 * PUT /api/leads/:id
 */
exports.updateLead = async (req, res) => {
  try {
    const { name, email, status } = req.body;
    const companyId = req.companyId;

    // findOneAndUpdate with companyId ensures cross-tenant data isolation
    const lead = await Lead.findOneAndUpdate(
      { _id: req.params.id, companyId },
      { name, email, status },
      { new: true, runValidators: true }
    );

    if (!lead) {
      return res.status(404).json({ message: 'Lead not found or unauthorized' });
    }

    res.json(lead);
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to update lead' });
  }
};

/**
 * Get AI Insights and intelligence metrics for leads
 * GET /api/leads/ai-insights
 */
exports.getAiInsights = async (req, res) => {
  try {
    // Ensure correct casting for the aggregation pipeline
    const companyId = new mongoose.Types.ObjectId(req.companyId);

    // Run metrics aggregation
    const stats = await Lead.aggregate([
      { $match: { companyId, aiScore: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          averageScore: { $avg: '$aiScore' },
          totalScoredLeads: { $sum: 1 },
          hot: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'hot'] }, 1, 0] } },
          warm: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'warm'] }, 1, 0] } },
          cold: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'cold'] }, 1, 0] } },
          high_intent: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'high_intent'] }, 1, 0] } },
          at_risk: { $sum: { $cond: [{ $eq: ['$aiScoreLabel', 'at_risk'] }, 1, 0] } }
        }
      }
    ]);

    const metrics = stats[0] || {};

    // Fetch top priority leads
    const topLeads = await Lead.find({ companyId, aiScore: { $gt: 0 } })
      .sort({ aiScore: -1 })
      .limit(10)
      .select('name email aiScore aiScoreLabel aiConfidence');

    res.json({
      averageScore: metrics.averageScore || 0,
      totalScoredLeads: metrics.totalScoredLeads || 0,
      temperatureBreakdown: {
        hot: metrics.hot || 0,
        warm: metrics.warm || 0,
        cold: metrics.cold || 0,
        high_intent: metrics.high_intent || 0,
        at_risk: metrics.at_risk || 0
      },
      topLeads
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Failed to fetch AI insights' });
  }
};