const mongoose = require('mongoose');

const decisionMakerSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    title: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const salesOpportunitySchema = new mongoose.Schema(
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
    proposalValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    expectedCloseDate: {
      type: Date,
      default: null,
    },
    probability: {
      type: Number,
      min: 0,
      max: 100,
      default: 20,
    },
    stage: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'new_lead',
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'USD',
    },
    competitors: {
      type: [String],
      default: [],
    },
    objections: {
      type: [String],
      default: [],
    },
    decisionMaker: {
      type: decisionMakerSchema,
      default: () => ({}),
    },
    selectedModules: {
      type: [String],
      default: [],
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
    onboardingFee: {
      type: Number,
      min: 0,
      default: 0,
    },
    customSetupFee: {
      type: Number,
      min: 0,
      default: 0,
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
    collection: 'sales_opportunities',
  }
);

salesOpportunitySchema.index({ companyId: 1, salesLeadId: 1 }, { unique: true });
salesOpportunitySchema.index({ companyId: 1, expectedCloseDate: 1, probability: -1 });

salesOpportunitySchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('SalesOpportunity', salesOpportunitySchema);
