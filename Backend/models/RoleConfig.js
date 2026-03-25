const mongoose = require('mongoose');

const roleConfigSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true,
  },
  roles: [{
    key: String,
    name: String,
    description: String,
    category: String,
    permissions: [{
      module: String,
      actions: [String],
      scopes: [String],
    }],
    fieldAccess: {
      type: Map,
      of: String, // 'read-only', 'read-write', 'hidden'
    },
    managerEnabled: { type: Boolean, default: false },
    isHeadOffice: { type: Boolean, default: false },
  }],
  defaultRole: String,
}, {
  timestamps: true,
});

roleConfigSchema.index({ companyId: 1 });

module.exports = mongoose.model('RoleConfig', roleConfigSchema);

