const mongoose = require('mongoose');

const salesStageSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    order: { type: Number, required: true, min: 0 },
    probability: { type: Number, min: 0, max: 100, default: 0 },
    description: { type: String, trim: true, default: '' },
    requireNotesOnEntry: { type: Boolean, default: false },
    autoTaskType: { type: String, trim: true, default: '' },
    autoTaskOffsetHours: { type: Number, min: 0, default: 0 },
    autoEmailTemplateKey: { type: String, trim: true, default: '' },
    requireNextFollowUp: { type: Boolean, default: false },
    terminalType: {
      type: String,
      enum: ['active', 'won', 'lost', 'onboarding'],
      default: 'active',
    },
    defaultPriority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
  },
  { _id: false }
);

const salesAutomationRuleSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, lowercase: true, default: '' },
    name: { type: String, trim: true, default: '' },
    triggerEvent: { type: String, trim: true, lowercase: true, default: '' },
    taskType: { type: String, trim: true, default: '' },
    offsetDays: { type: Number, min: 0, default: 0 },
    markAtRiskAfterDays: { type: Number, min: 0, default: 0 },
    requireLostReason: { type: Boolean, default: false },
    notifyRoleKeys: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const salesPipelineConfigSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    workingDays: {
      type: [{ type: Number, min: 0, max: 6 }],
      default: [1, 2, 3, 4, 5],
    },
    startHour: {
      type: String,
      trim: true,
      default: '09:00',
    },
    endHour: {
      type: String,
      trim: true,
      default: '18:00',
    },
    slotInterval: {
      type: Number,
      min: 5,
      max: 240,
      default: 30,
    },
    timezone: {
      type: String,
      trim: true,
      default: 'UTC',
    },
    reminderLeadMinutes: {
      type: Number,
      min: 0,
      default: 60,
    },
    reminderFrequencyMinutes: {
      type: Number,
      min: 15,
      default: 180,
    },
    escalationAfterMinutes: {
      type: Number,
      min: 0,
      default: 1440,
    },
    escalationUserIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    mandatoryNextFollowUp: {
      type: Boolean,
      default: true,
    },
    defaultProposalValidityDays: {
      type: Number,
      min: 1,
      default: 14,
    },
    allowDiscounts: {
      type: Boolean,
      default: true,
    },
    stages: {
      type: [salesStageSchema],
      default: [],
    },
    automationRules: {
      type: [salesAutomationRuleSchema],
      default: [],
    },
    defaultPlanOptions: {
      type: [String],
      default: ['starter', 'growth', 'enterprise'],
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'sales_pipeline_configs',
  }
);

salesPipelineConfigSchema.index({ companyId: 1 }, { unique: true });

salesPipelineConfigSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('SalesPipelineConfig', salesPipelineConfigSchema);
