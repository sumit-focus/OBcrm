const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Company = require('../models/Company');
const Branch = require('../models/Branch');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  clearAuthSessionCookie,
  setAuthSessionCookie,
} = require('../src/modules/auth/auth.cookie');

const {
  ensureCompanySaaSSetup,
  getDefaultRoleKey,
} = require('../services/tenantProvisioning.service');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is not set!');
  process.exit(1);
}
const TOKEN_EXPIRES = '7d';

const serializeAuthUser = async (user, company, options = {}) => {
  const userObj = user.toObject ? user.toObject() : user;
  const cleanUser = {
    _id: userObj._id,
    name: userObj.name,
    email: userObj.email,
    role: userObj.role,
    primaryRoleKey: userObj.primaryRoleKey,
    isHeadOffice: userObj.isHeadOffice,
    managerEnabled: userObj.managerEnabled,
    companyId: userObj.companyId,
    branchId: userObj.branchId,
    ...options,
  };
  delete cleanUser.password;
  return cleanUser;
};

const serializeCompactUser = (user) => {
  const userObj = typeof user === 'object' ? user : {};
  return {
    _id: userObj._id,
    name: userObj.name,
    email: userObj.email,
    role: userObj.role,
    primaryRoleKey: userObj.primaryRoleKey,
    branchId: userObj.branchId,
  };
};

// ==================== COMPANY REGISTRATION ====================
exports.registerCompany = async (req, res) => {
  try {
    const { companyName, email, password, name, country } = req.body;

    if (!companyName || !email || !password || !name) {
      return sendError(res, 400, 'companyName, email, password, and name are required');
    }

    // Check if company already exists
    const existingCompany = await Company.findOne({ email });
    if (existingCompany) {
      return sendError(res, 409, 'Company with this email already exists');
    }

    // Check if user email is globally unique
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return sendError(res, 409, 'Email already in use');
    }

    // Generate a unique companyId
    const companyIdStr = 'COMP_' + Math.random().toString(36).substring(2, 15).toUpperCase();

    // Create new company normally now that owner is optional
    const companyDoc = {
      companyId: companyIdStr,
      name: companyName,
      email,
      country: country || 'US',
      subscription: {
        plan: 'free',
        status: 'trial',
        features: ['students_crm'],
      },
      limits: {
        maxUsers: 5,
        maxStudents: 100,
        maxCounselors: 3,
      },
      isActive: true,
      createdAt: new Date(),
    };

    const companyModel = new Company(companyDoc);

    const company = await companyModel.save();

    await ensureCompanySaaSSetup(company._id);
    const headOfficeBranch = await Branch.findOne({ companyId: company._id, isHeadOffice: true });

    const user = new User({
      companyId: company._id,
      branchId: headOfficeBranch?._id,
      name,
      email,
      password,
      role: 'head_office_admin',
      primaryRoleKey: 'head_office_admin',
      isHeadOffice: true,
      managerEnabled: true,
      isActive: true,
    });

    await user.save();
    await Company.findByIdAndUpdate(company._id, {
      owner: user._id,
      headOfficeBranchId: headOfficeBranch?._id,
    });

    // Generate JWT
    const token = jwt.sign(
      { userId: user._id, companyId: company._id, role: user.role },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRES }
    );

    const serializedUser = await serializeAuthUser(user, company);

    sendSuccess(res, 201, 'Company registered successfully', {
      token,
      company: { id: company._id, name: company.name },
      user: serializedUser,
    });
  } catch (error) {
    console.error(error);
    if (error.code === 11000) {
      return sendError(res, 409, 'Email already in use', error.message);
    }
    sendError(res, 500, 'Failed to register company', error.message);
  }
};

// ==================== USER REGISTRATION (BY ADMIN) ====================
exports.register = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      branchId,
      companyId: bodyCompanyId,
      supervisor,
      permissionBundleIds,
      primaryRoleKey,
      isHeadOffice,
      managerEnabled,
    } = req.body;
    const companyId = req.companyId || bodyCompanyId;

    if (!name || !email || !password) {
      return sendError(res, 400, 'name, email, and password are required');
    }

    if (!companyId) {
      return sendError(res, 401, 'Company context missing - unauthorized');
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return sendError(res, 404, 'Company not found');
    }

    const existingUser = await User.findOne({ companyId, email });
    if (existingUser) {
      return sendError(res, 409, 'User with this email already exists in your company');
    }

    await ensureCompanySaaSSetup(companyId);
    const normalizedRole = role ? role.toLowerCase() : 'frontdesk';
    const resolvedRoleKey = getDefaultRoleKey(primaryRoleKey || normalizedRole);

    const user = new User({
      companyId,
      branchId: branchId || req.user?.branchId || company.headOfficeBranchId,
      name,
      email,
      password,
      role: normalizedRole,
      primaryRoleKey: resolvedRoleKey,
      supervisor: supervisor || undefined,
      reportsTo: supervisor || undefined,
      permissionBundleIds: Array.isArray(permissionBundleIds) ? permissionBundleIds : [],
      isHeadOffice: Boolean(isHeadOffice),
      managerEnabled: Boolean(managerEnabled),
      invitedBy: req.user?._id,
      isActive: true,
    });
    await user.save();

    const serializedUser = await serializeAuthUser(user, company);

    sendSuccess(res, 201, 'User created successfully', {
      user: serializedUser,
    });
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 409, 'Email already in use', error.message);
    }
    sendError(res, 500, 'Failed to create user', error.message);
  }
};

// ==================== LOGIN ====================
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return sendError(res, 400, 'Email and password are required');
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return sendError(res, 401, 'Invalid credentials');
    }

    const company = await Company.findById(user.companyId);
    if (!company) {
      return sendError(res, 401, 'Company is inactive');
    }

    if (!company.isActive && !['super_admin', 'super_admin_manager'].includes(user.role)) {
      return sendError(res, 401, 'Company is inactive');
    }

    if (!user.isActive) {
      return sendError(res, 401, 'User account is inactive');
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return sendError(res, 401, 'Invalid credentials');
    }

    await ensureCompanySaaSSetup(user.companyId);
    const fullUser = await User.findById(user._id).select('-password');
    const serializedUser = await serializeAuthUser(fullUser, company);

    const token = jwt.sign(
      {
        userId: user._id,
        companyId: user.companyId,
        role: user.role,
        primaryRoleKey: fullUser.primaryRoleKey || user.role,
        email: user.email,
      },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRES }
    );
    setAuthSessionCookie(res, token);

    sendSuccess(res, 200, 'Login successful', {
      token,
      user: serializedUser,
    });
  } catch (error) {
    sendError(res, 500, 'Login failed', error.message);
  }
};

// ==================== LOGOUT ====================
exports.logout = async (req, res) => {
  try {
    clearAuthSessionCookie(res);
    sendSuccess(res, 200, 'Logout successful');
  } catch (error) {
    sendError(res, 500, 'Logout failed', error.message);
  }
};

// ==================== GET ME ====================
exports.getMe = async (req, res) => {
  try {
    if (!req.user) {
      return sendError(res, 401, 'Authentication required');
    }

    if (!req.user.isActive || !req.company) {
      return sendError(res, 404, 'User not found');
    }

    const serializedUser = await serializeAuthUser(req.user, req.company, {
      branch: req.user.branchId,
      effectiveAccess: req.user.effectiveAccess,
    });
    res.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
    sendSuccess(res, 200, 'User profile retrieved', serializedUser);
  } catch (error) {
    sendError(res, 500, 'Failed to get profile', error.message);
  }
};

// ==================== LIST COMPANY USERS ====================
exports.getCompanyUsers = async (req, res) => {
  try {
    const isCompactView = String(req.query.compact || '').toLowerCase() === 'dashboard';
    const query = {
      companyId: req.companyId,
      isActive: true,
    };

    if (req.query.role) {
      query.role = String(req.query.role).toLowerCase();
    }

    if (req.query.branchId) {
      query.branchId = req.query.branchId;
    }

    const users = await User.find(query)
      .select(
        isCompactView
          ? 'name email role primaryRoleKey branchId avatar jobTitle department isOnline lastSeen isHeadOffice managerEnabled countries createdAt'
          : 'name email role primaryRoleKey branchId avatar jobTitle department isOnline lastSeen isHeadOffice managerEnabled countries permissionBundleIds roleId permissions fieldAccessOverrides updatedAt'
      )
      .populate('branchId', 'name code isHeadOffice')
      .sort({ name: 1 })
      .lean();

    if (isCompactView) {
      res.set('Cache-Control', 'private, max-age=30, stale-while-revalidate=60');
      return sendSuccess(res, 200, 'Company users retrieved', {
        users: users.map((user) => serializeCompactUser(user)),
      });
    }

    const enrichedUsers = await Promise.all(
      users.map(async (user) => ({
        ...(await serializeAuthUser(user, null, { branch: user.branchId })),
      }))
    );

    sendSuccess(res, 200, 'Company users retrieved', { users: enrichedUsers });
  } catch (error) {
    sendError(res, 500, 'Failed to get company users', error.message);
  }
};
