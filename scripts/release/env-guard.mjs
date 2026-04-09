#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, repoRoot, isPlaceholderValue, normalizeBoolean } from './utils.mjs';

const args = parseArgs();
const profile = String(args.profile || process.env.ENV_GUARD_PROFILE || 'templates').trim();

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const requireEnv = (name, options = {}) => {
  const {
    minLength = 1,
    type = 'string',
    httpsOnly = false,
    allowPlaceholder = false,
    optional = false,
  } = options;
  const value = process.env[name];

  if (!value) {
    if (optional) {
      return '';
    }
    throw new Error(`${name} is required for the ${profile} env guard profile.`);
  }

  const normalizedValue = String(value).trim();
  assert(
    normalizedValue.length >= minLength,
    `${name} must be at least ${minLength} characters long.`
  );

  if (!allowPlaceholder) {
    assert(!isPlaceholderValue(normalizedValue), `${name} cannot be a placeholder value.`);
  }

  if (type === 'email') {
    assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedValue), `${name} must be a valid email.`);
  }

  if (type === 'url') {
    let parsedValue;
    try {
      parsedValue = new URL(normalizedValue);
    } catch (error) {
      throw new Error(`${name} must be a valid URL.`);
    }

    if (httpsOnly) {
      assert(parsedValue.protocol === 'https:', `${name} must use https.`);
    }
  }

  return normalizedValue;
};

const requireEnvFileKeys = (relativeFilePath, requiredKeys) => {
  const absoluteFilePath = path.resolve(repoRoot, relativeFilePath);
  assert(fs.existsSync(absoluteFilePath), `${relativeFilePath} is missing.`);

  const fileContent = fs.readFileSync(absoluteFilePath, 'utf8');
  const definedKeys = new Set(
    fileContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => line.split('=')[0].trim())
  );

  const missingKeys = requiredKeys.filter((key) => !definedKeys.has(key));
  assert(
    missingKeys.length === 0,
    `${relativeFilePath} is missing required keys: ${missingKeys.join(', ')}`
  );
};

const runTemplatesGuard = () => {
  requireEnvFileKeys('Backend/.env.example', [
    'MONGO_URI',
    'JWT_SECRET',
    'NODE_ENV',
    'FRONTEND_URL',
    'FRONTEND_URLS',
    'AUTH_COOKIE_NAME',
  ]);

  requireEnvFileKeys('Frontend/.env.example', [
    'NEXT_PUBLIC_API_URL',
    'REACT_APP_API_URL',
    'NEXT_PUBLIC_APP_NAME',
  ]);
};

const runCiGuard = () => {
  requireEnv('VERCEL_TOKEN', { minLength: 10 });
  requireEnv('VERCEL_ORG_ID', { minLength: 5 });
  requireEnv('VERCEL_PROJECT_ID', { minLength: 5 });
  requireEnv('FRONTEND_PRODUCTION_URL', { type: 'url', httpsOnly: true });
  requireEnv('BACKEND_PRODUCTION_URL', { type: 'url', httpsOnly: true });
  requireEnv('RENDER_PRODUCTION_DEPLOY_HOOK', { type: 'url', httpsOnly: true });
  requireEnv('QA_SUPERADMIN_EMAIL', { type: 'email' });
  requireEnv('QA_SUPERADMIN_PASSWORD', { minLength: 12 });
  requireEnv('ALERT_WEBHOOK_URL', {
    type: 'url',
    httpsOnly: true,
    optional: true,
  });
};

const runRollbackGuard = () => {
  requireEnv('RENDER_PRODUCTION_DEPLOY_HOOK', { type: 'url', httpsOnly: true });
  requireEnv('VERCEL_TOKEN', { minLength: 10 });
  requireEnv('VERCEL_ORG_ID', { minLength: 5 });
  requireEnv('VERCEL_PROJECT_ID', { minLength: 5 });

  if (normalizeBoolean(process.env.RENDER_AUTO_ROLLBACK_STRICT, false)) {
    requireEnv('RENDER_API_KEY', { minLength: 10 });
    requireEnv('RENDER_PRODUCTION_SERVICE_ID', { minLength: 5 });
  }
};

const runProductionGuard = () => {
  runCiGuard();
  runRollbackGuard();
};

const profiles = {
  templates: runTemplatesGuard,
  ci: runCiGuard,
  rollback: runRollbackGuard,
  production: runProductionGuard,
};

if (!profiles[profile]) {
  console.error(
    `Unsupported env guard profile "${profile}". Valid options: ${Object.keys(profiles).join(', ')}`
  );
  process.exit(1);
}

try {
  profiles[profile]();
  console.log(`PASS env guard profile "${profile}"`);
} catch (error) {
  console.error(`FAIL env guard profile "${profile}": ${error.message}`);
  process.exit(1);
}
