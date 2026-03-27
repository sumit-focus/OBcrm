const mongoose = require('mongoose');

const salesProposalSchema = new mongoose.Schema(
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
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesOpportunity',
      default: null,
    },
    proposalNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    planKey: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    planName: {
      type: String,
      trim: true,
      default: '',
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'USD',
    },
    subtotal: {
      type: Number,
      min: 0,
      default: 0,
    },
    discountType: {
      type: String,
      enum: ['none', 'flat', 'percent'],
      default: 'none',
    },
    discountValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    onboardingFee: {
      type: Number,
      min: 0,
      default: 0,
    },
    setupFee: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    userLimit: {
      type: Number,
      min: 0,
      default: 0,
    },
    branchLimit: {
      type: Number,
      min: 0,
      default: 0,
    },
    modules: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'sent', 'viewed', 'accepted', 'rejected'],
      default: 'draft',
      index: true,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    viewedAt: {
      type: Date,
      default: null,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    validUntil: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'sales_proposals',
  }
);

salesProposalSchema.index({ companyId: 1, proposalNumber: 1 }, { unique: true });
salesProposalSchema.index({ companyId: 1, salesLeadId: 1, createdAt: -1 });

salesProposalSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('SalesProposal', salesProposalSchema);
