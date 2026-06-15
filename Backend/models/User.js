const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const PLATFORM_ROLE_KEYS = new Set(['super_admin', 'super_admin_manager']);
const getNormalizedRoleKey = (user = {}) =>
  String(user?.primaryRoleKey || user?.role || '')
    .trim()
    .toLowerCase();

const userSchema = new mongoose.Schema(
  {
    // Tenant users require a company. Platform users operate without tenant scope.
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: function requiredCompanyId() {
        return !PLATFORM_ROLE_KEYS.has(getNormalizedRoleKey(this));
      },
      index: true,
      // CRITICAL: Tenant-scoped users must keep company isolation.
    },

    // Auth
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      // Unique per company (compound index below)
    },

    phone: {
      type: String,
    },

    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      index: true,
    },

    additionalBranchIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
      },
    ],

    accessibleBranchIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
      },
    ],

    countries: [
      {
        type: String,
        trim: true,
      },
    ],

    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // Don't return password in queries by default
    },

    // Role & Permissions - UPDATED for multi-tenancy
    role: {
      type: String,
      enum: {
        values: [
          'super_admin',
          'super_admin_manager',
          'sales_manager',
          'sales_rep',
          'onboarding_manager',
          'account_manager',
          'admin',
          'tenant_admin',
          'manager',
          'branch_admin',
          'counselor',
          'counsellor',
          'sales',
          'finance',
          'operations',
          'marketing',
          'reception',
          'visa_officer',
          'accountant',
          'frontdesk',
          'follow_up_team',
          'application_officer',
          'branch_manager',
          'head_office_admin',
          'agent',
        ],
        message: 'Invalid role',
      },
      default: 'admin',
      lowercase: true,
      index: true,
      // super_admin: Global access to all companies (NOT company-specific)
      // admin: Full access to their company
      // manager: Can manage counselors and some reports
      // counselor: Can see assigned students only
    },

    // Permissions: For granular access control
    permissions: [
      {
        resource: {
          type: String,
          enum: [
            'students',
            'leads',
            'applications',
            'reports',
            'users',
            'settings',
            'billing',
            'audit_logs',
          ],
        },
        actions: [
          {
            type: String,
            enum: ['view', 'create', 'edit', 'delete', 'export'],
          },
        ],
      },
    ],

    primaryRoleKey: {
      type: String,
      trim: true,
      lowercase: true,
    },

    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
    },

    permissionBundleIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PermissionBundle',
      },
    ],

    isHeadOffice: {
      type: Boolean,
      default: false,
    },

    managerEnabled: {
      type: Boolean,
      default: false,
    },

    fieldAccessOverrides: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    // Profile
    avatar: String,
    jobTitle: String,
    department: String,
    bio: String,

    // Internal chat presence
    isOnline: {
      type: Boolean,
      default: false,
      index: true,
    },
    lastSeen: Date,

    // Preferences
    preferredLanguage: {
      type: String,
      default: 'en',
      enum: ['en', 'es', 'fr', 'de', 'hi'],
    },
    timezone: String,

    emailNotifications: {
      dailyReport: { type: Boolean, default: true },
      weeklyReport: { type: Boolean, default: true },
      studentUpdates: { type: Boolean, default: true },
      systemAlerts: { type: Boolean, default: true },
    },

    // Status & Activity
    isActive: {
      type: Boolean,
      default: true,
    },

    lastLogin: Date,
    lastLoginIP: String,

    // Security: Prevent brute force
    loginAttempts: {
      type: Number,
      default: 0,
    },

    lockUntil: Date, // Account locked until this date

    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },

    twoFactorSecret: String,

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

    passwordResetRequestedAt: {
      type: Date,
      default: null,
      select: false,
    },

    // API Keys (for integrations)
    apiKeys: [
      {
        key: String,
        name: String,
        createdAt: Date,
        lastUsed: Date,
      },
    ],

    // For managers/counselors: Who supervises them
    supervisor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    reportsTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // Metadata & Timestamps
    metadata: mongoose.Schema.Types.Mixed,

    createdAt: {
      type: Date,
      default: Date.now,
    },

    updatedAt: {
      type: Date,
      default: Date.now,
    },

    deletedAt: Date, // Soft delete
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

// CRITICAL: Compound indexes for multi-tenancy
userSchema.index({ companyId: 1, email: 1 }, { unique: true });
userSchema.index({ companyId: 1, role: 1 });
userSchema.index({ companyId: 1, branchId: 1, role: 1 });
userSchema.index({ companyId: 1, countries: 1 });
userSchema.index({ companyId: 1, isActive: 1 });
userSchema.index({ companyId: 1, isOnline: 1 });

// Middleware: Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  this.updatedAt = new Date();
});

// Invalidate the auth-context cache whenever role/permission/branch fields change so revoked
// access takes effect on the next request instead of waiting for the 5s cache TTL.
const PERMISSION_FIELDS_TO_WATCH = [
  'role',
  'primaryRoleKey',
  'roleId',
  'permissions',
  'permissionBundleIds',
  'branchId',
  'additionalBranchIds',
  'accessibleBranchIds',
  'isHeadOffice',
  'managerEnabled',
  'fieldAccessOverrides',
  'isActive',
];

const invalidateAuthCacheForUser = (companyId) => {
  if (!companyId) return;
  try {
    // Lazy require to avoid a circular dependency at module load time.
    // eslint-disable-next-line global-require
    const { clearAuthContextCache } = require('../middleware/AuthMiddleware');
    if (typeof clearAuthContextCache === 'function') {
      clearAuthContextCache(String(companyId));
    }
  } catch (error) {
    // Don't crash a save just because cache wiring failed.
  }
};

userSchema.pre('save', function preSavePermissionFlag(next) {
  this.$_permissionMutated = PERMISSION_FIELDS_TO_WATCH.some((field) => this.isModified(field));
  next();
});

userSchema.post('save', function postSavePermissionFlag(doc) {
  if (this.$_permissionMutated) {
    invalidateAuthCacheForUser(doc.companyId);
  }
});

userSchema.post('findOneAndUpdate', function postFindOneAndUpdate(doc) {
  if (!doc) return;
  const update = this.getUpdate() || {};
  const flat = { ...(update.$set || {}), ...update };
  const touched = PERMISSION_FIELDS_TO_WATCH.some((field) => Object.prototype.hasOwnProperty.call(flat, field));
  if (touched) {
    invalidateAuthCacheForUser(doc.companyId);
  }
});

// Method: Compare password
userSchema.methods.comparePassword = async function (plainPassword) {
  return await bcrypt.compare(plainPassword, this.password);
};

// Method: Generate JWT payload
userSchema.methods.toJWTPayload = function () {
  return {
    userId: this._id,
    companyId: this.companyId, // CRITICAL: Include in JWT
    email: this.email,
    name: this.name,
    role: this.role,
    primaryRoleKey: this.primaryRoleKey || this.role,
    branchId: this.branchId,
    isHeadOffice: this.isHeadOffice,
    avatar: this.avatar,
  };
};

// Method: Check if user has permission
userSchema.methods.hasPermission = function (resource, action) {
  if (this.role === 'super_admin') return true; // Super admin has all permissions

  const effectivePermissions = this.effectiveAccess?.permissions;
  if (Array.isArray(effectivePermissions)) {
    const permission = effectivePermissions.find((entry) => entry.module === resource);
    if (!permission) {
      return false;
    }
    return (
      permission.actions.includes('manage') ||
      permission.actions.includes('full_access') ||
      permission.actions.includes(action)
    );
  }

  const permission = this.permissions.find((p) => p.resource === resource);
  if (!permission) return false;

  return permission.actions.includes(action);
};

// Method: Is account locked
userSchema.methods.isLocked = function () {
  return this.lockUntil && this.lockUntil > Date.now();
};

// Method: Increment login attempts
userSchema.methods.incLoginAttempts = async function () {
  if (this.lockUntil && this.lockUntil < Date.now()) {
    this.loginAttempts = 1;
    this.lockUntil = undefined;
  } else {
    this.loginAttempts += 1;
    if (this.loginAttempts >= 5) {
      this.lockUntil = new Date(Date.now() + 2 * 60 * 60 * 1000);
    }
  }
  return this.save();
};

// Method: Reset login attempts
userSchema.methods.resetLoginAttempts = async function () {
  this.loginAttempts = 0;
  this.lockUntil = undefined;
  this.lastLogin = new Date();
  return this.save();
};

userSchema.virtual('tenantId').get(function tenantIdGetter() {
  return this.companyId;
});

module.exports = mongoose.model('User', userSchema);
