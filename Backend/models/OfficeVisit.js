const mongoose = require('mongoose');

const officeVisitSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true,
  },
  leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: false, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: false, index: true },
  visitDate: { type: Date, required: true },
  branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: false, index: true },
  handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  visitOutcome: { type: String, required: true },
  notes: { type: String },
  nextAction: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

officeVisitSchema.index({ companyId: 1, leadId: 1, createdAt: -1 });
officeVisitSchema.index({ companyId: 1, studentId: 1, createdAt: -1 });

module.exports = mongoose.model('OfficeVisit', officeVisitSchema);
