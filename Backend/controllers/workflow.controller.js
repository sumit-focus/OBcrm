const mongoose = require('mongoose');
const { sendSuccess, sendError } = require('../utils/responseHandler');

// Define Workflow Stage Schema
const workflowStageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  order: { type: Number, required: true },
  color: { type: String, default: '#3B82F6' },
  icon: { type: String, default: '📋' },
  isActive: { type: Boolean, default: true },
  isDefault: { type: Boolean, default: false },
  rules: [{
    condition: { type: String, required: true }, // field, operator, value
    action: { type: String, required: true }, // next_stage, send_email, assign_user
    actionValue: { type: String }, // value for the action
    isActive: { type: Boolean, default: true }
  }],
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const WorkflowStage = mongoose.model('WorkflowStage', workflowStageSchema);

/**
 * Get all workflow stages for current tenant
 * GET /api/workflow-stages
 */
exports.getWorkflowStages = async (req, res) => {
  try {
    const companyId = req.companyId;
    
    const stages = await WorkflowStage.find({ companyId })
      .populate('createdBy', 'name email')
      .sort({ order: 1, createdAt: 1 });
    
    sendSuccess(res, 200, 'Workflow stages retrieved', { stages });
  } catch (error) {
    sendError(res, 500, 'Failed to retrieve workflow stages', error.message);
  }
};

/**
 * Create a new workflow stage
 * POST /api/workflow-stages
 */
exports.createWorkflowStage = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { name, description, order, color, icon, isActive = true, rules } = req.body;
    
    if (!name || order === undefined) {
      return sendError(res, 400, 'Name and order are required');
    }
    
    const workflowStage = new WorkflowStage({
      name,
      description,
      order,
      color,
      icon,
      isActive,
      rules: rules || [],
      companyId,
      createdBy: req.userId
    });
    
    await workflowStage.save();
    
    await workflowStage.populate('createdBy', 'name email');
    
    sendSuccess(res, 201, 'Workflow stage created', { stage: workflowStage });
  } catch (error) {
    sendError(res, 500, 'Failed to create workflow stage', error.message);
  }
};

/**
 * Update a workflow stage
 * PUT /api/workflow-stages/:id
 */
exports.updateWorkflowStage = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.companyId;
    const { name, description, order, color, icon, isActive, rules } = req.body;
    
    const stage = await WorkflowStage.findOne({ _id: id, companyId });
    if (!stage) {
      return sendError(res, 404, 'Workflow stage not found');
    }
    
    // Update fields
    if (name) stage.name = name;
    if (description !== undefined) stage.description = description;
    if (order !== undefined) stage.order = order;
    if (color) stage.color = color;
    if (icon) stage.icon = icon;
    if (isActive !== undefined) stage.isActive = isActive;
    if (rules) stage.rules = rules;
    
    stage.updatedAt = new Date();
    await stage.save();
    
    await stage.populate('createdBy', 'name email');
    
    sendSuccess(res, 200, 'Workflow stage updated', { stage });
  } catch (error) {
    sendError(res, 500, 'Failed to update workflow stage', error.message);
  }
};

/**
 * Delete a workflow stage
 * DELETE /api/workflow-stages/:id
 */
exports.deleteWorkflowStage = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.companyId;
    
    const stage = await WorkflowStage.findOneAndDelete({ _id: id, companyId });
    if (!stage) {
      return sendError(res, 404, 'Workflow stage not found');
    }
    
    // Check if there are any leads in this stage
    const Lead = require('../models/Lead');
    const leadsInStage = await Lead.countDocuments({ 
      companyId, 
      'pipelineStatus.stage': order 
    });
    
    if (leadsInStage > 0) {
      return sendError(res, 400, 'Cannot delete stage with existing leads');
    }
    
    sendSuccess(res, 200, 'Workflow stage deleted', { stage });
  } catch (error) {
    sendError(res, 500, 'Failed to delete workflow stage', error.message);
  }
};

/**
 * Reorder workflow stages
 * PUT /api/workflow-stages/reorder
 */
exports.reorderStages = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { stageOrders } = req.body; // Array of { id, order }
    
    if (!Array.isArray(stageOrders)) {
      return sendError(res, 400, 'Stage orders must be an array');
    }
    
    const updatePromises = stageOrders.map(({ id, order }) =>
      WorkflowStage.updateOne(
        { _id: id, companyId },
        { order, updatedAt: new Date() }
      )
    );
    
    await Promise.all(updatePromises);
    
    sendSuccess(res, 200, 'Workflow stages reordered');
  } catch (error) {
    sendError(res, 500, 'Failed to reorder workflow stages', error.message);
  }
};

/**
 * Get default workflow stages
 * GET /api/workflow-stages/default
 */
exports.getDefaultStages = async (req, res) => {
  try {
    const defaultStages = [
      {
        name: 'New',
        description: 'Newly created leads',
        order: 1,
        color: '#6B7280',
        icon: '🆕',
        isDefault: true
      },
      {
        name: 'Contacted',
        description: 'Initial contact made',
        order: 2,
        color: '#F59E0B',
        icon: '📞',
        isDefault: true
      },
      {
        name: 'Qualified',
        description: 'Lead qualified for follow-up',
        order: 3,
        color: '#10B981',
        icon: '✅',
        isDefault: true
      },
      {
        name: 'Counselling Scheduled',
        description: 'Counselling session scheduled',
        order: 4,
        color: '#3B82F6',
        icon: '📅',
        isDefault: true
      },
      {
        name: 'Application Started',
        description: 'Application process initiated',
        order: 5,
        color: '#8B5CF6',
        icon: '📝',
        isDefault: true
      },
      {
        name: 'Documents Pending',
        description: 'Waiting for required documents',
        order: 6,
        color: '#F97316',
        icon: '📄',
        isDefault: true
      },
      {
        name: 'Application Submitted',
        description: 'Application submitted to university',
        order: 7,
        color: '#6366F1',
        icon: '📤',
        isDefault: true
      },
      {
        name: 'Offer Received',
        description: 'University offer received',
        order: 8,
        color: '#10B981',
        icon: '🎉',
        isDefault: true
      },
      {
        name: 'Visa Applied',
        description: 'Visa application submitted',
        order: 9,
        color: '#F59E0B',
        icon: '🛂',
        isDefault: true
      },
      {
        name: 'Enrolled',
        description: 'Student enrolled successfully',
        order: 10,
        color: '#059669',
        icon: '🎓',
        isDefault: true
      },
      {
        name: 'Lost',
        description: 'Lead lost or not interested',
        order: 11,
        color: '#EF4444',
        icon: '❌',
        isDefault: true
      }
    ];
    
    sendSuccess(res, 200, 'Default workflow stages retrieved', { stages: defaultStages });
  } catch (error) {
    sendError(res, 500, 'Failed to retrieve default stages', error.message);
  }
};

/**
 * Apply workflow rules to a lead
 * POST /api/workflow-stages/apply-rules
 */
exports.applyWorkflowRules = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { leadId, currentStage, triggerEvent } = req.body;
    
    if (!leadId || !currentStage) {
      return sendError(res, 400, 'Lead ID and current stage are required');
    }
    
    // Get workflow stages for this company
    const stages = await WorkflowStage.find({ companyId, isActive: true })
      .sort({ order: 1 });
    
    const currentStageObj = stages.find(s => s.name === currentStage);
    if (!currentStageObj) {
      return sendError(res, 404, 'Current stage not found');
    }
    
    // Apply rules for current stage
    const results = [];
    
    for (const rule of currentStageObj.rules) {
      if (!rule.isActive) continue;
      
      try {
        const result = await evaluateRule(rule, leadId, triggerEvent, req);
        results.push({
          rule: rule.condition,
          result,
          executed: true
        });
      } catch (error) {
        results.push({
          rule: rule.condition,
          error: error.message,
          executed: false
        });
      }
    }
    
    sendSuccess(res, 200, 'Workflow rules applied', { results });
  } catch (error) {
    sendError(res, 500, 'Failed to apply workflow rules', error.message);
  }
};

// Helper function to evaluate workflow rules
async function evaluateRule(rule, leadId, triggerEvent, req) {
  const { condition, action, actionValue } = rule;
  const Lead = require('../models/Lead');
  
  try {
    // Get lead data
    const lead = await Lead.findOne({ _id: leadId, companyId: req.companyId });
    if (!lead) {
      throw new Error('Lead not found');
    }
    
    // Parse condition (format: "field:operator:value")
    const [field, operator, value] = condition.split(':');
    const fieldValue = getFieldValue(lead, field);
    
    // Evaluate condition
    let conditionMet = false;
    switch (operator) {
      case 'equals':
        conditionMet = fieldValue === value;
        break;
      case 'not_equals':
        conditionMet = fieldValue !== value;
        break;
      case 'greater_than':
        conditionMet = Number(fieldValue) > Number(value);
        break;
      case 'less_than':
        conditionMet = Number(fieldValue) < Number(value);
        break;
      case 'contains':
        conditionMet = String(fieldValue).toLowerCase().includes(String(value).toLowerCase());
        break;
      default:
        conditionMet = true; // Default to true if operator not recognized
    }
    
    if (!conditionMet) {
      return { conditionMet, message: 'Condition not met' };
    }
    
    // Execute action if condition is met
    const actionResult = await executeAction(action, actionValue, lead, req);
    
    return { conditionMet, actionResult };
  } catch (error) {
    throw new Error(`Rule evaluation failed: ${error.message}`);
  }
}

function getFieldValue(lead, fieldName) {
  const fieldPath = fieldName.split('.');
  let value = lead;
  
  for (const path of fieldPath) {
    value = value?.[path];
  }
  
  return value;
}

async function executeAction(action, actionValue, lead, req) {
  switch (action) {
    case 'next_stage':
      // Move lead to next stage
      lead.pipelineStatus = { stage: actionValue, updatedAt: new Date() };
      await lead.save();
      return { action: 'moved_to_stage', stage: actionValue };
      
    case 'send_email':
      // Send email notification
      return { action: 'email_sent', template: actionValue };
      
    case 'assign_user':
      // Assign lead to user
      lead.assignedCounsellor = actionValue;
      await lead.save();
      return { action: 'assigned_to_user', user: actionValue };
      
    case 'create_task':
      // Create a task
      return { action: 'task_created', details: actionValue };
      
    default:
      return { action: 'unknown', details: actionValue };
  }
}
