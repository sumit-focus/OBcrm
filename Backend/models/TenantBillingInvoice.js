const mongoose = require('mongoose');

const tenantBillingInvoiceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      index: true,
    },
    createdByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    planKey: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'starter',
    },
    planName: {
      type: String,
      trim: true,
      default: '',
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'USD',
    },
    billingPeriodStart: Date,
    billingPeriodEnd: Date,
    billingPeriodLabel: {
      type: String,
      trim: true,
      default: '',
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    paidAt: Date,
    status: {
      type: String,
      enum: ['pending', 'paid', 'overdue', 'void'],
      default: 'pending',
      index: true,
    },
    notes: {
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
    collection: 'tenant_billing_invoices',
  }
);

tenantBillingInvoiceSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
tenantBillingInvoiceSchema.index({ companyId: 1, status: 1, dueDate: 1 });

tenantBillingInvoiceSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('TenantBillingInvoice', tenantBillingInvoiceSchema);
