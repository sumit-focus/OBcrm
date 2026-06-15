const { sendSuccess, sendError } = require('../utils/responseHandler');
const AutomationRule = require('../models/AutomationRule');
const AutomationLog = require('../models/AutomationLog');

// Tenant-facing automation CRUD. Persists to the same `AutomationRule` collection used by
// the platform-level handlers in platform.controller.js so there is one source of truth.
// Routes are mounted at /api/automations and gated by `requirePermission('automations', …)`.

const normalizeModule = (value) => String(value || 'leads').trim().toLowerCase();
const normalizeTriggerEvent = (value, fallback = 'lead.created') =>
  String(value || fallback).trim().toLowerCase();

const buildPayload = (body, userId) => ({
  name: String(body.name || '').trim(),
  module: normalizeModule(body.module || body.trigger?.module),
  triggerEvent: normalizeTriggerEvent(body.triggerEvent || body.trigger?.event),
  conditions: Array.isArray(body.conditions) ? body.conditions : [],
  actions: Array.isArray(body.actions) ? body.actions : [],
  isActive: body.enabled === false || body.isActive === false ? false : true,
  updatedBy: userId,
});

exports.getAutomations = async (req, res) => {
  try {
    const [rules, logs] = await Promise.all([
      AutomationRule.find({ companyId: req.companyId }).sort({ updatedAt: -1 }).lean(),
      AutomationLog.find({ companyId: req.companyId }).sort({ runAt: -1 }).limit(50).lean(),
    ]);
    return sendSuccess(res, 200, 'Automation rules retrieved', { rules, logs });
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve automation rules', error.message);
  }
};

exports.createAutomation = async (req, res) => {
  try {
    const payload = buildPayload(req.body, req.user?._id);
    if (!payload.name) {
      return sendError(res, 400, 'Automation name is required');
    }

    const automation = await AutomationRule.create({
      ...payload,
      companyId: req.companyId,
      branchId: req.body.branchId || null,
      createdBy: req.user?._id,
    });

    return sendSuccess(res, 201, 'Automation rule created', { automation });
  } catch (error) {
    return sendError(res, 500, 'Failed to create automation rule', error.message);
  }
};

exports.updateAutomation = async (req, res) => {
  try {
    const payload = buildPayload(req.body, req.user?._id);
    if (!payload.name) {
      return sendError(res, 400, 'Automation name is required');
    }

    const automation = await AutomationRule.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { $set: payload },
      { new: true, runValidators: true }
    );

    if (!automation) {
      return sendError(res, 404, 'Automation rule not found');
    }

    return sendSuccess(res, 200, 'Automation rule updated', { automation });
  } catch (error) {
    return sendError(res, 500, 'Failed to update automation rule', error.message);
  }
};

exports.deleteAutomation = async (req, res) => {
  try {
    const removed = await AutomationRule.findOneAndDelete({
      _id: req.params.id,
      companyId: req.companyId,
    });
    if (!removed) {
      return sendError(res, 404, 'Automation rule not found');
    }
    return sendSuccess(res, 200, 'Automation rule deleted');
  } catch (error) {
    return sendError(res, 500, 'Failed to delete automation rule', error.message);
  }
};

exports.executeAutomation = async (req, res) => {
  try {
    const triggerEvent = normalizeTriggerEvent(req.body.event || req.body.triggerEvent, '');
    if (!triggerEvent) {
      return sendError(res, 400, 'event is required');
    }

    const rules = await AutomationRule.find({
      companyId: req.companyId,
      triggerEvent,
      isActive: true,
    }).lean();

    // Persist one log entry per matched rule so downstream listeners and reports can aggregate.
    // Side-effect execution (assign, notify, etc.) lives in services/automation.service.js when
    // wired to specific modules; this endpoint records the dispatch.
    if (rules.length) {
      await AutomationLog.insertMany(
        rules.map((rule) => ({
          companyId: req.companyId,
          ruleId: rule._id,
          module: rule.module,
          status: 'skipped',
          message: `Dispatched ${triggerEvent}`,
          metadata: { triggerEvent, payload: req.body.data || {}, requestedBy: req.user?._id },
        })),
        { ordered: false }
      ).catch(() => null);
    }

    return sendSuccess(res, 200, 'Automation execution requested', {
      matchedRules: rules.map((rule) => ({ _id: rule._id, name: rule.name })),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to execute automation', error.message);
  }
};
