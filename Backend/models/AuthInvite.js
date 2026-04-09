const mongoose = require('mongoose');

const authInviteSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    role: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    type: {
      type: String,
      enum: ['tenant_admin_activation'],
      default: 'tenant_admin_activation',
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      select: false,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdByRole: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    delivery: {
      status: {
        type: String,
        default: 'pending',
        trim: true,
        lowercase: true,
      },
      attemptedAt: {
        type: Date,
        default: null,
      },
      mode: {
        type: String,
        default: '',
      },
      messageId: {
        type: String,
        default: '',
      },
      response: {
        type: String,
        default: '',
      },
      accepted: [
        {
          type: String,
          trim: true,
        },
      ],
      rejected: [
        {
          type: String,
          trim: true,
        },
      ],
      errorCode: {
        type: String,
        default: '',
        trim: true,
      },
      errorMessageSafe: {
        type: String,
        default: '',
        trim: true,
      },
      errorMessage: {
        type: String,
        default: '',
        trim: true,
      },
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'auth_invites',
  }
);

authInviteSchema.index({ companyId: 1, userId: 1, type: 1, createdAt: -1 });
authInviteSchema.index({ email: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model('AuthInvite', authInviteSchema);
