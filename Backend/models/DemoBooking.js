const mongoose = require('mongoose');

const demoBookingSchema = new mongoose.Schema(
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
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    duration: {
      type: Number,
      min: 15,
      max: 480,
      default: 45,
    },
    meetingLink: {
      type: String,
      trim: true,
      default: '',
    },
    assignedRep: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    outcome: {
      type: String,
      enum: ['scheduled', 'attended', 'no_show', 'needs_followup', 'ready_for_proposal', 'cancelled'],
      default: 'scheduled',
    },
    followupRequired: {
      type: Boolean,
      default: true,
    },
    reminderSentAt: {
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
  },
  {
    timestamps: true,
    collection: 'sales_demo_bookings',
  }
);

demoBookingSchema.index({ companyId: 1, assignedRep: 1, scheduledAt: 1 });
demoBookingSchema.index({ companyId: 1, salesLeadId: 1, createdAt: -1 });

demoBookingSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('DemoBooking', demoBookingSchema);
