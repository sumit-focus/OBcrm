const TenantConfig = require('../models/TenantConfig');
const WorkflowConfig = require('../models/WorkflowConfig');
const RoleConfig = require('../models/RoleConfig');
const NotificationConfig = require('../models/NotificationConfig');
const { DEFAULT_ROLE_TEMPLATES } = require('../constants/rbac');

class ConfigService {
  // Get tenant config with defaults
  async getTenantConfig(companyId) {
    let config = await TenantConfig.findOne({ companyId });
    if (!config) {
      config = new TenantConfig({ companyId });
      await config.save();
    }
    return config;
  }

  // Get workflow config with defaults
  async getWorkflowConfig(companyId) {
    let config = await WorkflowConfig.findOne({ companyId });
    if (!config) {
      config = new WorkflowConfig({ 
        companyId,
        leadStages: [
          { id: 'new', name: 'New Lead', color: '#3B82F6', position: 1 },
          { id: 'contacted', name: 'Contacted', color: '#10B981', position: 2 },
          { id: 'qualified', name: 'Qualified', color: '#F59E0B', position: 3 },
          { id: 'proposal', name: 'Proposal', color: '#EF4444', position: 4 },
          { id: 'closed', name: 'Closed', color: '#6B7280', position: 5 },
        ],
      });
      await config.save();
    }
    return config;
  }

  // Get role config with defaults
  async getRoleConfig(companyId) {
    let config = await RoleConfig.findOne({ companyId });
    if (!config) {
      config = new RoleConfig({ 
        companyId,
        roles: DEFAULT_ROLE_TEMPLATES,
        defaultRole: 'frontdesk',
      });
      await config.save();
    }
    return config;
  }

  // Update tenant config
  async updateTenantConfig(companyId, data) {
    return TenantConfig.findOneAndUpdate(
      { companyId },
      data,
      { new: true, runValidators: true, upsert: true }
    );
  }

  // Similar for other configs...
  async updateWorkflowConfig(companyId, data) {
    return WorkflowConfig.findOneAndUpdate(
      { companyId },
      data,
      { new: true, runValidators: true, upsert: true }
    );
  }

  async getNotificationConfig(companyId) {
    let config = await NotificationConfig.findOne({ companyId });
    if (!config) {
      config = new NotificationConfig({ companyId });
      await config.save();
    }
    return config;
  }
}

module.exports = new ConfigService();

