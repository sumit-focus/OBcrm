const mongoose = require('mongoose');

const applicationLookupViewSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
      index: true,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    filters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    sort: {
      field: { type: String, trim: true, default: 'updatedAt' },
      order: { type: String, enum: ['asc', 'desc'], default: 'desc' },
    },
    columns: {
      type: [String],
      default: [],
    },
    isShared: {
      type: Boolean,
      default: false,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'application_lookup_views',
  }
);

applicationLookupViewSchema.index({ companyId: 1, ownerUserId: 1, name: 1 }, { unique: true });
applicationLookupViewSchema.index({ companyId: 1, branchId: 1, isShared: 1, updatedAt: -1 });

applicationLookupViewSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('ApplicationLookupView', applicationLookupViewSchema);
