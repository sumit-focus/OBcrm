const mongoose = require('mongoose');

// Persisted record of every inbound delivery / bounce / open / click / complaint
// event from the configured email provider. The provider-specific payload is
// kept verbatim under `raw` for audit; the normalized fields make it easy to
// surface in dashboards or trigger automation.
const emailEventSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['sendgrid', 'postmark', 'smtp'], required: true, index: true },
    eventType: {
      type: String,
      enum: [
        'delivered',
        'opened',
        'clicked',
        'bounced',
        'dropped',
        'spam_complaint',
        'unsubscribed',
        'deferred',
        'subscription_change',
        'unknown',
      ],
      required: true,
      index: true,
    },
    messageId: { type: String, trim: true, index: true },
    recipient: { type: String, trim: true, lowercase: true, index: true },
    subject: { type: String, trim: true },
    occurredAt: { type: Date, required: true, index: true },
    bounceCategory: { type: String, trim: true },
    reason: { type: String, trim: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    raw: { type: mongoose.Schema.Types.Mixed, default: {} },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', index: true },
  },
  { timestamps: true, collection: 'email_events' }
);

emailEventSchema.index({ provider: 1, eventType: 1, occurredAt: -1 });
emailEventSchema.index({ companyId: 1, occurredAt: -1 });

module.exports = mongoose.model('EmailEvent', emailEventSchema);
