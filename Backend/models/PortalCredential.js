const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const portalCredentialSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    subjectType: {
      type: String,
      enum: ['student', 'agent'],
      required: true,
      index: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    lastLoginIp: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

portalCredentialSchema.index({ companyId: 1, subjectType: 1, email: 1 }, { unique: true });
portalCredentialSchema.index({ companyId: 1, subjectType: 1, subjectId: 1 }, { unique: true });

portalCredentialSchema.pre('save', async function hashPortalPassword(next) {
  if (!this.isModified('passwordHash')) {
    return next();
  }

  if (String(this.passwordHash).startsWith('$2')) {
    return next();
  }

  const salt = await bcrypt.genSalt(10);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  next();
});

portalCredentialSchema.methods.comparePassword = async function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

portalCredentialSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('PortalCredential', portalCredentialSchema);
