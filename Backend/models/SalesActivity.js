const mongoose = require('mongoose');

const salesActivitySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    salesLeadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesLead',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'call',
        'email',
        'whatsapp',
        'meeting',
        'demo',
        'note',
        'proposal',
        'followup',
        'stage_change',
        'assignment',
        'onboarding',
        'billing',
      ],
      default: 'note',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    outcome: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    dueAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'sales_activities',
  }
);

salesActivitySchema.index({ companyId: 1, salesLeadId: 1, createdAt: -1 });
salesActivitySchema.index({ companyId: 1, createdBy: 1, createdAt: -1 });

salesActivitySchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('SalesActivity', salesActivitySchema);
