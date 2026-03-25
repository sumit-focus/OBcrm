const mongoose = require('mongoose');

const visaEmailLogSchema = new mongoose.Schema(
  {
    // Multi-tenancy & Relations
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    visaApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VisaApplication',
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      index: true,
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      sparse: true,
    },

    // Email Metadata
    emailProviderMessageId: { type: String, required: true, index: true },
    threadId: { type: String, index: true },
    from: { type: String, required: true },
    to: [{ type: String }],
    cc: [{ type: String }],
    bcc: [{ type: String }],
    subject: { type: String, required: true },
    bodyText: { type: String, required: true },
    bodyHtml: { type: String },
    attachments: [
      {
        filename: String,
        contentType: String,
        size: Number,
        url: String,
      },
    ],
    receivedAt: { type: Date, default: Date.now },
    sentAt: { type: Date },

    // AI Analysis
    classification: {
      type: String,
      enum: [
        'interview_invite',
        'additional_docs_request',
        'approval_notice',
        'rejection_notice',
        'medical_request',
        'decision_pending',
        'appeal_instructions',
        'other',
        'unclear',
      ],
      default: 'unclear',
    },
    extractedSignals: [String],
    aiSummary: { type: String },
    aiConfidence: { type: Number, min: 0, max: 1 },
    suggestedVisaStage: String,
    requiresHumanReview: { type: Boolean, default: false },
    keyEvidencePhrases: [String],

    // Processing Status
    processedByAI: { type: Boolean, default: false },
    humanReviewed: { type: Boolean, default: false },
    humanReviewNotes: { type: String },
    finalAppliedStatus: String,
    statusAppliedAt: { type: Date },
    appliedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // Audit
    rawHeaders: { type: Object },
    processedAt: { type: Date },
    duplicateOf: { type: mongoose.Schema.Types.ObjectId, ref: 'VisaEmailLog' },
  },
  {
    timestamps: true,
  }
);

// Indexes
visaEmailLogSchema.index({ companyId: 1, visaApplicationId: 1, receivedAt: -1 });
visaEmailLogSchema.index({ companyId: 1, emailProviderMessageId: 1 }, { unique: true });
visaEmailLogSchema.index({ companyId: 1, classification: 1 });
visaEmailLogSchema.index({ companyId: 1, 'aiConfidence': 1 });

// TTL: Keep emails for 2 years
visaEmailLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 63072000 });

module.exports = mongoose.model('VisaEmailLog', visaEmailLogSchema);

