const mongoose = require('mongoose');

const salesTaskSchema = new mongoose.Schema(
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
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['followup', 'demo', 'proposal', 'onboarding', 'billing', 'qualification', 'custom'],
      default: 'followup',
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
    dueAt: {
      type: Date,
      default: null,
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['open', 'completed', 'cancelled', 'overdue'],
      default: 'open',
      index: true,
    },
    completionNote: {
      type: String,
      trim: true,
      default: '',
    },
    completedAt: {
      type: Date,
      default: null,
    },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sourceActivityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesActivity',
      default: null,
    },
    sourceStage: {
      type: String,
      trim: true,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'sales_tasks',
  }
);

salesTaskSchema.index({ companyId: 1, assignedTo: 1, status: 1, dueAt: 1 });
salesTaskSchema.index({ companyId: 1, salesLeadId: 1, createdAt: -1 });

salesTaskSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('SalesTask', salesTaskSchema);
