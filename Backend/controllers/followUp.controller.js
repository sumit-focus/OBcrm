const mongoose = require('mongoose');
const Lead = require('../models/Lead');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  buildScopedClause,
  mergeFiltersWithAnd,
} = require('../services/accessControl.service');

/**
 * Get follow-ups visible to the current user. Honours assignee / branch / team scope so
 * a counsellor cannot read another counsellor's follow-ups.
 * GET /api/follow-ups
 */
exports.getFollowUps = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { status, limit = 50, page = 1 } = req.query;

    const scopedClause = await buildScopedClause(req.user, 'followups', {
      branchField: 'branchId',
      assigneeFields: ['assignedCounsellor', 'assignedTo', 'primaryAssigneeId'],
      creatorFields: ['createdByUser'],
      ownerFields: ['ownerUserId'],
    });

    const query = mergeFiltersWithAnd(
      { companyId },
      scopedClause,
      status && status !== 'all' ? { 'followUps.status': status } : {}
    );

    const leads = await Lead.find(query)
      .select('followUps name email mobile')
      .populate('followUps.scheduledBy', 'name email')
      .populate('followUps.completedBy', 'name email')
      .lean();

    // Flatten follow-ups from all leads
    const allFollowUps = leads.reduce((acc, lead) => {
      const followUpsWithLead = lead.followUps.map((followUp) => ({
        ...followUp,
        leadId: lead._id,
        leadName: lead.name,
        leadEmail: lead.email,
        leadMobile: lead.mobile
      }));
      return acc.concat(followUpsWithLead);
    }, []);

    // Sort by scheduled date (newest first)
    allFollowUps.sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt));

    // Pagination
    const startIndex = (page - 1) * limit;
    const paginatedFollowUps = allFollowUps.slice(startIndex, startIndex + parseInt(limit));

    sendSuccess(res, 200, 'Follow-ups retrieved', {
      followUps: paginatedFollowUps,
      total: allFollowUps.length,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (error) {
    sendError(res, 500, 'Failed to retrieve follow-ups', error.message);
  }
};

/**
 * Create a new follow-up
 * POST /api/follow-ups
 */
exports.createFollowUp = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { leadId, scheduledAt, type, notes, priority = 'normal' } = req.body;

    if (!leadId || !scheduledAt || !type) {
      return sendError(res, 400, 'Lead ID, scheduled date, and type are required');
    }

    const lead = await Lead.findOne({ _id: leadId, companyId });
    if (!lead) {
      return sendError(res, 404, 'Lead not found');
    }

    const followUp = {
      scheduledAt: new Date(scheduledAt),
      type,
      notes: notes || '',
      priority,
      status: 'pending',
      scheduledBy: req.userId,
      createdAt: new Date()
    };

    lead.followUps.push(followUp);
    await lead.save();

    sendSuccess(res, 201, 'Follow-up created', { followUp });
  } catch (error) {
    sendError(res, 500, 'Failed to create follow-up', error.message);
  }
};

/**
 * Update a follow-up
 * PUT /api/follow-ups/:id
 */
exports.updateFollowUp = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.companyId;
    const { scheduledAt, type, notes, priority, status } = req.body;

    // Find lead containing this follow-up
    const lead = await Lead.findOne({
      companyId,
      'followUps._id': id
    });

    if (!lead) {
      return sendError(res, 404, 'Follow-up not found');
    }

    const followUp = lead.followUps.id(id);
    if (!followUp) {
      return sendError(res, 404, 'Follow-up not found');
    }

    // Update fields
    if (scheduledAt) followUp.scheduledAt = new Date(scheduledAt);
    if (type) followUp.type = type;
    if (notes !== undefined) followUp.notes = notes;
    if (priority) followUp.priority = priority;
    if (status) followUp.status = status;

    await lead.save();

    sendSuccess(res, 200, 'Follow-up updated', { followUp });
  } catch (error) {
    sendError(res, 500, 'Failed to update follow-up', error.message);
  }
};

/**
 * Delete a follow-up
 * DELETE /api/follow-ups/:id
 */
exports.deleteFollowUp = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.companyId;

    // Find and remove follow-up
    const lead = await Lead.findOneAndUpdate(
      { companyId, 'followUps._id': id },
      { $pull: { followUps: { _id: id } } },
      { new: true }
    );

    if (!lead) {
      return sendError(res, 404, 'Follow-up not found');
    }

    sendSuccess(res, 200, 'Follow-up deleted');
  } catch (error) {
    sendError(res, 500, 'Failed to delete follow-up', error.message);
  }
};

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
      return sendError(res, 404, 'Lead not found');
    }

    const followUp = lead.followUps.id(followUpId);
    if (!followUp || followUp.status === 'completed') {
      return sendError(res, 400, 'Follow-up not found or already completed');
    }

    followUp.status = 'completed';
    followUp.completedAt = new Date();
    followUp.completedBy = req.userId;
    if (completionNotes) followUp.completionNotes = completionNotes;
    if (outcomeType) followUp.outcomeType = outcomeType;
    if (nextFollowUpDate) followUp.nextFollowUpDate = new Date(nextFollowUpDate);

    await lead.save();

    sendSuccess(res, 200, 'Follow-up completed', { lead });
  } catch (error) {
    sendError(res, 400, error.message || 'Failed to complete follow-up');
  }
};

