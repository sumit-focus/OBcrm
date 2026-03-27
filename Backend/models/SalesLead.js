const mongoose = require('mongoose');

const salesLeadSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    contactPerson: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    country: {
      type: String,
      trim: true,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    consultancyType: {
      type: String,
      trim: true,
      default: '',
    },
    teamSize: {
      type: Number,
      min: 0,
      default: 0,
    },
    branchCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    source: {
      type: String,
      trim: true,
      default: 'manual',
    },
    campaign: {
      type: String,
      trim: true,
      default: '',
    },
    targetCountriesServed: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['open', 'stalled', 'won', 'lost', 'onboarding'],
      default: 'open',
      index: true,
    },
    pipelineStage: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'new_lead',
      index: true,
    },
    interestLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    estimatedDealValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    desiredPlan: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    nextFollowupAt: {
      type: Date,
      default: null,
      index: true,
    },
    followupCycleActive: {
      type: Boolean,
      default: true,
    },
    demoScheduledAt: {
      type: Date,
      default: null,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastActivityType: {
      type: String,
      trim: true,
      default: 'lead_created',
    },
    latestProposalStatus: {
      type: String,
      enum: ['none', 'draft', 'sent', 'viewed', 'accepted', 'rejected'],
      default: 'none',
    },
    latestDemoOutcome: {
      type: String,
      enum: ['none', 'scheduled', 'attended', 'no_show', 'needs_followup', 'ready_for_proposal'],
      default: 'none',
    },
    lostReason: {
      type: String,
      trim: true,
      default: '',
    },
    wonAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'sales_leads',
  }
);

salesLeadSchema.index({ companyId: 1, pipelineStage: 1, updatedAt: -1 });
salesLeadSchema.index({ companyId: 1, assignedTo: 1, nextFollowupAt: 1 });
salesLeadSchema.index({ companyId: 1, ownerUserId: 1, status: 1 });
salesLeadSchema.index({ companyId: 1, companyName: 1 });
salesLeadSchema.index({ companyId: 1, email: 1 });

salesLeadSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('SalesLead', salesLeadSchema);
