const mongoose = require('mongoose');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const Lead = require('../models/Lead');
const User = require('../models/User');

/**
 * Get all automation rules for current tenant
 * GET /api/automations
 */
exports.getAutomations = async (req, res) => {
  try {
    const companyId = req.companyId;
    
    // This would typically come from a database collection
    // For now, return default automation rules
    const defaultRules = [
      {
        id: 'assign-by-country',
        name: 'Assign Lead by Country',
        enabled: true,
        trigger: { event: 'lead_created' },
        conditions: [
          { field: 'country', operator: 'equals', value: 'USA' }
        ],
        actions: [
          { type: 'assign_to_user', value: 'usa-counsellor' }
        ]
      },
      {
        id: 'follow-up-reminder',
        name: 'Send Follow-up Reminder',
        enabled: true,
        trigger: { event: 'follow_up_overdue' },
        conditions: [],
        actions: [
          { type: 'send_email', template: 'follow_up_reminder' },
          { type: 'notify_counsellor' }
        ]
      },
      {
        id: 'invoice-payment',
        name: 'Send Invoice Payment Reminder',
        enabled: true,
        trigger: { event: 'invoice_created' },
        conditions: [
          { field: 'amount', operator: 'greater_than', value: 1000 }
        ],
        actions: [
          { type: 'send_email', template: 'payment_reminder', delay: '7_days' }
        ]
      }
    ];
    
    sendSuccess(res, 200, 'Automation rules retrieved', { rules: defaultRules });
  } catch (error) {
    sendError(res, 500, 'Failed to retrieve automation rules', error.message);
  }
};

/**
 * Create a new automation rule
 * POST /api/automations
 */
exports.createAutomation = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { name, trigger, conditions, actions, enabled = true } = req.body;
    
    if (!name || !trigger || !actions) {
      return sendError(res, 400, 'Name, trigger, and actions are required');
    }
    
    // Validate trigger structure
    if (!trigger.event) {
      return sendError(res, 400, 'Trigger event is required');
    }
    
    // Validate conditions
    if (conditions && !Array.isArray(conditions)) {
      return sendError(res, 400, 'Conditions must be an array');
    }
    
    // Validate actions
    if (!Array.isArray(actions)) {
      return sendError(res, 400, 'Actions must be an array');
    }
    
    const automation = {
      name,
      trigger,
      conditions: conditions || [],
      actions,
      enabled,
      companyId,
      createdBy: req.userId,
      createdAt: new Date()
    };
    
    // In a real implementation, this would be saved to database
    // For now, just return success
    sendSuccess(res, 201, 'Automation rule created', { automation });
  } catch (error) {
    sendError(res, 500, 'Failed to create automation rule', error.message);
  }
};

/**
 * Update an automation rule
 * PUT /api/automations/:id
 */
exports.updateAutomation = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.companyId;
    const { name, trigger, conditions, actions, enabled } = req.body;
    
    // In a real implementation, this would update the database
    // For now, just return success
    const updatedAutomation = {
      id,
      name,
      trigger,
      conditions,
      actions,
      enabled,
      companyId,
      updatedBy: req.userId,
      updatedAt: new Date()
    };
    
    sendSuccess(res, 200, 'Automation rule updated', { automation: updatedAutomation });
  } catch (error) {
    sendError(res, 500, 'Failed to update automation rule', error.message);
  }
};

/**
 * Delete an automation rule
 * DELETE /api/automations/:id
 */
exports.deleteAutomation = async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = req.companyId;
    
    // In a real implementation, this would delete from database
    // For now, just return success
    sendSuccess(res, 200, 'Automation rule deleted');
  } catch (error) {
    sendError(res, 500, 'Failed to delete automation rule', error.message);
  }
};

/**
 * Execute automation rules
 * POST /api/automations/execute
 */
exports.executeAutomation = async (req, res) => {
  try {
    const companyId = req.companyId;
    const { event, data } = req.body;
    
    if (!event) {
      return sendError(res, 400, 'Event is required');
    }
    
    // Get automation rules for this company
    const rules = await getAutomationRules(companyId, event);
    
    const results = [];
    
    for (const rule of rules) {
      if (rule.enabled && matchesConditions(rule.conditions, data)) {
        const result = await executeActions(rule.actions, data, req);
        results.push({
          ruleId: rule.id,
          ruleName: rule.name,
          executed: true,
          result
        });
      }
    }
    
    sendSuccess(res, 200, 'Automation executed', { results });
  } catch (error) {
    sendError(res, 500, 'Failed to execute automation', error.message);
  }
};

// Helper functions
async function getAutomationRules(companyId, event) {
  // In a real implementation, this would query database
  // For now, return mock rules
  return [
    {
      id: 'assign-by-country',
      name: 'Assign Lead by Country',
      enabled: true,
      trigger: { event: 'lead_created' },
      conditions: [
        { field: 'country', operator: 'equals', value: 'USA' }
      ],
      actions: [
        { type: 'assign_to_user', value: 'usa-counsellor' }
      ]
    }
  ];
}

function matchesConditions(conditions, data) {
  if (!conditions || conditions.length === 0) {
    return true;
  }
  
  return conditions.every(condition => {
    const { field, operator, value } = condition;
    const dataValue = data[field];
    
    switch (operator) {
      case 'equals':
        return dataValue === value;
      case 'not_equals':
        return dataValue !== value;
      case 'greater_than':
        return Number(dataValue) > Number(value);
      case 'less_than':
        return Number(dataValue) < Number(value);
      case 'contains':
        return String(dataValue).toLowerCase().includes(String(value).toLowerCase());
      default:
        return true;
    }
  });
}

async function executeActions(actions, data, req) {
  const results = [];
  
  for (const action of actions) {
    try {
      let result;
      
      switch (action.type) {
        case 'assign_to_user':
          // Assign lead to specific user
          result = await assignLeadToUser(data.leadId, action.value, req);
          break;
          
        case 'send_email':
          // Send email notification
          result = await sendEmailNotification(action.template, data, req);
          break;
          
        case 'notify_counsellor':
          // Send notification to counsellor
          result = await notifyCounsellor(data.assignedCounsellor, data, req);
          break;
          
        default:
          result = { message: `Unknown action type: ${action.type}` };
      }
      
      results.push({ action, result });
    } catch (error) {
      results.push({ action, error: error.message });
    }
  }
  
  return results;
}

// Mock action implementations
async function assignLeadToUser(leadId, userId, req) {
  // In a real implementation, this would update the lead in database
  return { message: `Lead ${leadId} assigned to user ${userId}` };
}

async function sendEmailNotification(template, data, req) {
  // In a real implementation, this would send an email
  return { message: `Email sent using template ${template}` };
}

async function notifyCounsellor(counsellorId, data, req) {
  // In a real implementation, this would create a notification
  return { message: `Counsellor ${counsellorId} notified` };
}
