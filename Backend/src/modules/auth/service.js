const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const Branch = require('../../models/Branch');
const Company = require('../../models/Company');

const { ensureCompanySaaSSetup, getDefaultRoleKey } = require('../../services/tenantProvisioning.service');
const { serializeAuthUser, serializeCompactUser } = require('./presenter');
const JWT_SECRET = process.env.JWT_SECRET;
const TOKEN_EXPIRES = '7d';

class AuthService {
  static async registerCompany(companyData) {
    const { companyName, email, password, name, country } = companyData;

    if (!companyName || !email || !password || !name) {
      throw new Error('companyName, email, password, and name are required');
    }

    const existingCompany = await Company.findOne({ email });
    if (existingCompany) {
      throw new Error('Company with this email already exists');
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new Error('Email already in use');
    }

    const companyIdStr = 'COMP_' + Math.random().toString(36).substring(2, 15).toUpperCase();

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

    const company = await new Company(companyDoc).save();
    await ensureCompanySaaSSetup(company._id);
    const headOfficeBranch = await Branch.findOne({ companyId: company._id, isHeadOffice: true });

    const user = new User({
      companyId: company._id,
      branchId: headOfficeBranch?._id,
      name,
      email,
      password: await bcrypt.hash(password, 12), // Hash here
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

    const token = jwt.sign(
      { userId: user._id, companyId: company._id, role: user.role },
      JWT_SECRET,
      { expiresIn: TOKEN_EXPIRES }
    );

    const serializedUser = await serializeAuthUser(user, company);

    return {
      token,
      company: { id: company._id, name: company.name },
      user: serializedUser,
    };
  }

  static async registerUser(userData, companyId, reqUser = null) {
    const {
      name,
      email,
      password,
      role,
      branchId,
      supervisor,
      permissionBundleIds,
      primaryRoleKey,
      isHeadOffice,
      managerEnabled,
    } = userData;

    if (!name || !email || !password) {
      throw new Error('name, email, and password are required');
    }

    const company = await Company.findById(companyId);
    if (!company) {
      throw new Error('Company not found');
    }

    const existingUser = await User.findOne({ companyId, email });
    if (existingUser) {
      throw new Error('User with this email already exists in your company');
    }

    await ensureCompanySaaSSetup(companyId);
    const normalizedRole = role ? role.toLowerCase() : 'frontdesk';
    const resolvedRoleKey = getDefaultRoleKey(primaryRoleKey || normalizedRole);

    const user = new User({
      companyId,
      branchId: branchId || reqUser?.branchId || company.headOfficeBranchId,
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role: normalizedRole,
      primaryRoleKey: resolvedRoleKey,
      supervisor: supervisor || undefined,
      reportsTo: supervisor || undefined,
      permissionBundleIds: Array.isArray(permissionBundleIds) ? permissionBundleIds : [],
      isHeadOffice: Boolean(isHeadOffice),
      managerEnabled: Boolean(managerEnabled),
      invitedBy: reqUser?._id,
      isActive: true,
    });
    await user.save();

    const serializedUser = await serializeAuthUser(user, company);

    return serializedUser;
  }

  static async login(email, password) {
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const company = await Company.findById(user.companyId);
    if (!company) {
      throw new Error('Company is inactive');
    }

    if (!company.isActive && !['super_admin', 'super_admin_manager'].includes(user.role)) {
      throw new Error('Company is inactive');
    }

    if (!user.isActive) {
      throw new Error('User account is inactive');
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      throw new Error('Invalid credentials');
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

    return {
      token,
      user: serializedUser,
    };
  }

  static async getMe(user, company) {
    if (!user.isActive || !company) {
      throw new Error('User not found');
    }

    return serializeAuthUser(user, company, {
      branch: user.branchId,
      effectiveAccess: user.effectiveAccess,
    });
  }

  static async getCompanyUsers(companyId, queryParams, compact = false) {
    const query = {
      companyId,
      isActive: true,
    };

    if (queryParams.role) {
      query.role = String(queryParams.role).toLowerCase();
    }

    if (queryParams.branchId) {
      query.branchId = queryParams.branchId;
    }

    const select = compact
      ? 'name email role primaryRoleKey branchId avatar jobTitle department isOnline lastSeen isHeadOffice managerEnabled countries createdAt'
      : 'name email role primaryRoleKey branchId avatar jobTitle department isOnline lastSeen isHeadOffice managerEnabled countries permissionBundleIds roleId permissions fieldAccessOverrides updatedAt';

    const users = await User.find(query)
      .select(select)
      .populate('branchId', 'name code isHeadOffice')
      .sort({ name: 1 })
      .lean();

    if (compact) {
      return users.map((user) => serializeCompactUser(user));
    }

    const enrichedUsers = await Promise.all(
      users.map(async (user) => ({
        ...(await serializeAuthUser(user, null, { branch: user.branchId })),
      }))
    );

    return enrichedUsers;
  }
}

module.exports = AuthService;
