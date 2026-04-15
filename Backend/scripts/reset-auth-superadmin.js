#!/usr/bin/env node
/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const User = require('../models/User');

const DEFAULT_EMAIL = 'sagar.trusteducation@gmail.com';
const DEFAULT_NAME = 'Sagar Trust Education';

const loadEnv = () => {
  const candidates = [
    path.resolve(__dirname, '../.env'),
    path.resolve(__dirname, '../../.env'),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
      return envPath;
    }
  }

  return null;
};

const requiredEnv = (key) => {
  const value = String(process.env[key] || '').trim();
  if (!value) {
    throw new Error(`${key} is required.`);
  }
  return value;
};

const generateStrongPassword = () => `TrustEdu!${crypto.randomBytes(12).toString('base64url')}`;

async function run() {
  const loadedEnvPath = loadEnv();
  const mongoUri = requiredEnv('MONGO_URI');
  const email = String(process.env.RESET_SUPERADMIN_EMAIL || DEFAULT_EMAIL).trim().toLowerCase();
  const name = String(process.env.RESET_SUPERADMIN_NAME || DEFAULT_NAME).trim();
  const plainPassword = process.env.RESET_SUPERADMIN_PASSWORD || generateStrongPassword();

  await mongoose.connect(mongoUri);

  try {
    const usersBefore = await User.countDocuments();
    const deleteResult = await User.deleteMany({});

    const user = new User({
      companyId: null,
      branchId: null,
      name,
      email,
      password: plainPassword,
      role: 'super_admin',
      primaryRoleKey: 'super_admin',
      permissions: [],
      isHeadOffice: false,
      managerEnabled: true,
      isActive: true,
      loginAttempts: 0,
      lockUntil: null,
      metadata: {
        resetSource: 'scripts/reset-auth-superadmin.js',
        resetAt: new Date().toISOString(),
      },
    });

    await user.save();

    const persistedUser = await User.findById(user._id).select('+password').lean();
    const usersAfter = await User.countDocuments();
    const superAdmins = await User.find({
      $or: [{ role: 'super_admin' }, { primaryRoleKey: 'super_admin' }],
    })
      .select('email role primaryRoleKey companyId isActive')
      .lean();

    console.log(
      JSON.stringify(
        {
          loadedEnvPath,
          mongoTarget:
            String(mongoUri).split('@')[1]?.split('/')[0] || String(mongoUri).split('/')[2] || '',
          deleted: {
            collection: 'users',
            deletedCount: deleteResult.deletedCount,
            usersBefore,
            usersAfter,
          },
          createdSuperAdmin: {
            id: String(user._id),
            email,
            role: user.role,
            primaryRoleKey: user.primaryRoleKey,
            companyId: persistedUser.companyId || null,
            isActive: persistedUser.isActive,
          },
          password: plainPassword,
          validation: {
            superAdminCount: superAdmins.length,
            superAdmins,
          },
        },
        null,
        2
      )
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(`reset-auth-superadmin failed: ${error.message}`);
  process.exit(1);
});
