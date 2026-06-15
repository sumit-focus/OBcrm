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
    username: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    // Marks whether the subject has rotated the auto-generated password yet.
    // The portal can surface a "change your password" nudge until this flips.
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    credentialsSentAt: {
      type: Date,
      default: null,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    disabledAt: {
      type: Date,
      default: null,
    },
    disabledByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Bumped whenever the credential's authentication identity rotates
    // (password change, password reset, admin re-issue, admin disable). All
    // previously-issued JWTs encode the version they were minted against, so
    // bumping this here invalidates them at next request without touching the
    // JWT secret or maintaining a denylist.
    tokenVersion: {
      type: Number,
      default: 0,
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
    loginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

portalCredentialSchema.index({ companyId: 1, subjectType: 1, email: 1 }, { unique: true });
portalCredentialSchema.index({ companyId: 1, subjectType: 1, subjectId: 1 }, { unique: true });
// Unique only when set so older records without a username do not collide on
// the empty string. Login resolves username -> credential through this index.
portalCredentialSchema.index(
  { companyId: 1, subjectType: 1, username: 1 },
  { unique: true, partialFilterExpression: { username: { $type: 'string', $gt: '' } } }
);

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

portalCredentialSchema.methods.isLocked = function isLocked() {
  return Boolean(this.lockUntil && this.lockUntil > Date.now());
};

portalCredentialSchema.methods.incLoginAttempts = async function incLoginAttempts() {
  if (this.lockUntil && this.lockUntil < Date.now()) {
    this.loginAttempts = 1;
    this.lockUntil = null;
  } else {
    this.loginAttempts += 1;
    if (this.loginAttempts >= 5) {
      this.lockUntil = new Date(Date.now() + 2 * 60 * 60 * 1000);
    }
  }

  return this.save();
};

portalCredentialSchema.methods.resetLoginAttempts = async function resetLoginAttempts() {
  this.loginAttempts = 0;
  this.lockUntil = null;
  this.lastLoginAt = new Date();
  return this.save();
};

portalCredentialSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('PortalCredential', portalCredentialSchema);
