const mongoose = require('mongoose');
const Lead = require('../models/Lead');
const { sendSuccess, sendError } = require('../utils/responseHandler');

/**
 * Complete a follow-up for a lead
 * PATCH /api/leads/:leadId/followups/:followUpId/complete
 */
exports.completeFollowUp = async (req, res) => {
  try {
    const { leadId, followUpId } = req.params;
    const companyId = req.companyId;
    const { nextFollowUpDate, completionNotes, outcomeType } = req.body;

    const lead = await Lead.findOne({ _id: leadId, companyId });
    if (!lead) {
      return res.status(404).json({ message: 'Lead not found' });
    }

    const followUp = lead.followUps.id(followUpId);
    if (!followUp || followUp.status === 'completed') {
      return res.status(400).json({ message: 'Follow-up not found or already completed' });
    }

    followUp.status = 'completed';
    followUp.completedAt = new Date();
    followUp.completedBy = req.user._id;
    if (completionNotes) followUp.completionNotes = completionNotes;
    if (outcomeType) followUp.outcomeType = outcomeType;
    if (nextFollowUpDate) followUp.nextFollowUpDate = new Date(nextFollowUpDate);

    await lead.save();

    res.json({ message: 'Follow-up completed', lead });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to complete follow-up' });
  }
};

