#!/usr/bin/env node
import { parseArgs, requestJson, writeJsonFile } from './utils.mjs';

const args = parseArgs();
const backendUrl = String(
  args.url || process.env.BACKEND_PRODUCTION_URL || process.env.QA_API_URL || ''
).replace(/\/+$/, '');
const artifactPath = String(
  args.artifact || process.env.BACKEND_VERIFY_ARTIFACT_PATH || ''
).trim();

if (!backendUrl) {
  console.error('FAIL backend verify: BACKEND_PRODUCTION_URL or --url is required.');
  process.exit(1);
}

const healthUrl = backendUrl.endsWith('/api') ? `${backendUrl.replace(/\/api$/, '')}/health` : `${backendUrl}/health`;

try {
  const healthResponse = await requestJson(healthUrl, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!healthResponse.ok) {
    throw new Error(
      `Backend health failed with ${healthResponse.status} ${healthResponse.statusText}`
    );
  }

  const payload = {
    status: 'PASS',
    backendUrl,
    health: healthResponse.body,
  };

  writeJsonFile(artifactPath, payload);
  console.log(JSON.stringify(payload, null, 2));
} catch (error) {
  const payload = {
    status: 'FAIL',
    backendUrl,
    message: error.message,
  };
  writeJsonFile(artifactPath, payload);
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}
