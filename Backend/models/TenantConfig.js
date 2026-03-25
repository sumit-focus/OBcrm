const mongoose = require('mongoose');

const tenantConfigSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true,
  },
  branding: {
    logoUrl: { type: String },
    primaryColor: { type: String, default: '#3B82F6' },
    secondaryColor: { type: String, default: '#1E40AF' },
    companyName: { type: String },
    faviconUrl: { type: String },
    customDomain: { type: String },
    customCss: { type: String },
  },
  notifications: {
    emailEnabled: { type: Boolean, default: true },
    smsEnabled: { type: Boolean, default: false },
    whatsappEnabled: { type: Boolean, default: false },
    templates: [{
      type: { type: String, enum: ['lead_new', 'followup_due', 'status_change'] },
      subject: String,
      body: String,
      enabled: { type: Boolean, default: true },
    }],
  },
  features: {
    leadScoringEnabled: { type: Boolean, default: true },
    aiInsightsEnabled: { type: Boolean, default: true },
    branchTransferEnabled: { type: Boolean, default: true },
  },
  limits: {
    maxLeads: { type: Number, default: 1000 },
    maxUsers: { type: Number, default: 10 },
    maxBranches: { type: Number, default: 5 },
  },
  customFields: [{
    name: String,
    type: { type: String, enum: ['text', 'number', 'date', 'select', 'multi'] },
    required: Boolean,
    module: { type: String, enum: ['lead', 'student', 'application'] },
  }],
}, {
  timestamps: true,
});

tenantConfigSchema.index({ companyId: 1 });

module.exports = mongoose.model('TenantConfig', tenantConfigSchema);

