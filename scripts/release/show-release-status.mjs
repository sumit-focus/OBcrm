#!/usr/bin/env node
import { getLatestStableTag, parseArgs, requestJson, resolveGitRefToSha } from './utils.mjs';

const args = parseArgs();
const frontendUrl = String(
  args.frontend || process.env.FRONTEND_PRODUCTION_URL || ''
).replace(/\/+$/, '');
const backendUrl = String(
  args.backend || process.env.BACKEND_PRODUCTION_URL || ''
).replace(/\/+$/, '');
const latestStableTag = getLatestStableTag();

const payload = {
  latestStableTag,
  latestStableSha: latestStableTag ? resolveGitRefToSha(latestStableTag) : '',
  frontend: null,
  backend: null,
};

if (frontendUrl) {
  payload.frontend = await requestJson(`${frontendUrl}/api/release/health`);
}

if (backendUrl) {
  payload.backend = await requestJson(`${backendUrl}/health`);
}

console.log(JSON.stringify(payload, null, 2));
