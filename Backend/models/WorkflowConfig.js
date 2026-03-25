const mongoose = require('mongoose');

const workflowConfigSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true,
  },
  leadStages: [{
    id: String,
    name: String,
    color: String,
    position: Number,
    actions: [String],
  }],
  followUpRules: [{
    daysAfter: Number,
    method: { type: String, enum: ['call', 'email', 'whatsapp'] },
    requiredAction: String,
    assignee: String, // role
  }],
  assignmentRules: [{
    condition: String, // JSON logic
    branchId: mongoose.Schema.Types.ObjectId,
    userRole: String,
  }],
  slas: [{
    stage: String,
    maxDays: Number,
    escalationRole: String,
  }],
}, {
  timestamps: true,
});

workflowConfigSchema.index({ companyId: 1 });

module.exports = mongoose.model('WorkflowConfig', workflowConfigSchema);

