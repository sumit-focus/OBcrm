const mongoose = require('mongoose');

const salesAccountSchema = new mongoose.Schema(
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
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    plan: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    contractStart: {
      type: Date,
      default: null,
    },
    contractEnd: {
      type: Date,
      default: null,
    },
    billingStatus: {
      type: String,
      enum: ['pending_setup', 'invoice_pending', 'active', 'past_due', 'cancelled'],
      default: 'pending_setup',
      index: true,
    },
    onboardingStatus: {
      type: String,
      enum: ['pending', 'tenant_draft', 'tenant_created', 'onboarding_in_progress', 'active', 'blocked'],
      default: 'pending',
      index: true,
    },
    accountManagerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    onboardingManagerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    proposalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesProposal',
      default: null,
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesOpportunity',
      default: null,
    },
    tenantBillingInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TenantBillingInvoice',
      default: null,
    },
    selectedModules: {
      type: [String],
      default: [],
    },
    contractValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    createInitialInvoice: {
      type: Boolean,
      default: true,
    },
    onboardingPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    handoffNotes: {
      type: String,
      trim: true,
      default: '',
    },
    convertedAt: {
      type: Date,
      default: Date.now,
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
    collection: 'sales_accounts',
  }
);

salesAccountSchema.index({ companyId: 1, salesLeadId: 1 }, { unique: true });
salesAccountSchema.index({ companyId: 1, onboardingStatus: 1, updatedAt: -1 });

module.exports = mongoose.model('SalesAccount', salesAccountSchema);
