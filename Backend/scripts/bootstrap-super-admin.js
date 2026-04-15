#!/usr/bin/env node
/* eslint-disable no-console */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const mongoose = require('mongoose');
const {
  bootstrapSuperAdmin,
  getSuperAdminBootstrapConfig,
} = require('../src/modules/auth/superAdminBootstrap');

const requiredEnv = (key) => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} is required.`);
  }
  return value;
};

async function run() {
  const mongoUri = requiredEnv('MONGO_URI');
  const config = getSuperAdminBootstrapConfig(process.env);

  if (!config) {
    throw new Error('SUPERADMIN_EMAIL is required.');
  }

  await mongoose.connect(mongoUri);

  try {
    const result = await bootstrapSuperAdmin(config);

    if (result.action === 'created') {
      console.log(`Created platform super admin ${result.email}.`);
    } else if (result.action === 'reset_password') {
      console.log(`Updated platform super admin ${result.email} and reset the password.`);
    } else if (result.action === 'upgraded') {
      console.log(`Elevated ${result.email} to platform super admin.`);
    } else if (result.action === 'detached') {
      console.log(`Detached legacy tenant scope from platform super admin ${result.email}.`);
    } else {
      console.log(`Verified existing super admin ${result.email}.`);
    }

    console.log('Super admin bootstrap complete.');
    console.log(`Workspace: ${result.companyName}`);
    console.log(`Email: ${result.email}`);
    console.log(
      config.resetPassword || result.action === 'created'
        ? 'Password: set from SUPERADMIN_PASSWORD'
        : 'Password: unchanged'
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(`Super admin bootstrap failed: ${error.message}`);
  process.exit(1);
});
