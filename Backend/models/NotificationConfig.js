const mongoose = require('mongoose');

const notificationConfigSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true,
  },
  triggers: [{
    event: { type: String, enum: ['lead_created', 'followup_due', 'status_change', 'assignment_change'] },
    enabled: { type: Boolean, default: true },
    channels: [{
      type: { type: String, enum: ['email', 'sms', 'whatsapp', 'in_app'] },
      templateId: String,
      delayMinutes: Number,
      conditions: mongoose.Schema.Types.Mixed,
    }],
  }],
  templates: [{
    id: String,
    name: String,
    event: String,
    subject: String,
    body: String,
    smsBody: String,
    variables: [String],
  }],
}, {
  timestamps: true,
});

notificationConfigSchema.index({ companyId: 1 });

module.exports = mongoose.model('NotificationConfig', notificationConfigSchema);

