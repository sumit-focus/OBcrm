const mongoose = require('mongoose');

const workingScheduleConfigSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
      index: true,
    },
    workingDays: {
      type: [{ type: Number, min: 0, max: 6 }],
      default: [1, 2, 3, 4, 5],
    },
    startHour: {
      type: String,
      trim: true,
      default: '10:00',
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
    escalationRoleKeys: {
      type: [String],
      default: [],
    },
    escalationUserIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    mandatoryNextFollowUp: {
      type: Boolean,
      default: true,
    },
    allowBranchOverrides: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'working_schedule_configs',
  }
);

workingScheduleConfigSchema.index({ companyId: 1, branchId: 1 }, { unique: true });
workingScheduleConfigSchema.index({ companyId: 1, isActive: 1, updatedAt: -1 });

workingScheduleConfigSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('WorkingScheduleConfig', workingScheduleConfigSchema);
