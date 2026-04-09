#!/usr/bin/env node
import { parseArgs, requestJson, writeJsonFile } from './utils.mjs';

const args = parseArgs();
const frontendUrl = String(
  args.url || process.env.FRONTEND_PRODUCTION_URL || process.env.QA_FRONTEND_URL || ''
).replace(/\/+$/, '');
const artifactPath = String(
  args.artifact || process.env.FRONTEND_VERIFY_ARTIFACT_PATH || ''
).trim();

if (!frontendUrl) {
  console.error('FAIL frontend verify: FRONTEND_PRODUCTION_URL or --url is required.');
  process.exit(1);
}

try {
  const healthResponse = await requestJson(`${frontendUrl}/api/release/health`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!healthResponse.ok) {
    throw new Error(
      `Frontend release health failed with ${healthResponse.status} ${healthResponse.statusText}`
    );
  }

  const payload = {
    status: 'PASS',
    frontendUrl,
    health: healthResponse.body,
  };

  writeJsonFile(artifactPath, payload);
  console.log(JSON.stringify(payload, null, 2));
} catch (error) {
  const payload = {
    status: 'FAIL',
    frontendUrl,
    message: error.message,
  };
  writeJsonFile(artifactPath, payload);
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}
