const mongoose = require('mongoose');

const paymentEntrySchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    reference: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    installmentLabel: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
      index: true,
    },
  },
  {
    timestamps: true,
    _id: true,
  }
);

const invoiceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      index: true,
    },
    applicantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Applicant',
    },
    createdByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    invoiceNumber: {
      type: String,
      unique: true,
      required: true,
    },
    items: [
      {
        description: String,
        amount: Number,
      },
    ],
    subTotal: Number,
    tax: {
      percentage: { type: Number, default: 0 },
      amount: { type: Number, default: 0 },
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'USD',
    },
    status: {
      type: String,
      enum: ['draft', 'sent', 'partially-paid', 'paid', 'void', 'overdue'],
      default: 'draft',
      index: true,
    },
    dueDate: Date,
    paidAt: Date,
    lastPaymentAt: Date,
    paymentMethod: String,
    payments: {
      type: [paymentEntrySchema],
      default: [],
    },
    paidAmount: {
      type: Number,
      default: 0,
    },
    balanceAmount: {
      type: Number,
      default: 0,
    },
    notes: String,
    pdfUrl: String,
    metadata: mongoose.Schema.Types.Mixed,
  },
  {
    timestamps: true,
  }
);

invoiceSchema.index({ companyId: 1, branchId: 1, status: 1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
