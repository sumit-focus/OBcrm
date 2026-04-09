#!/usr/bin/env node
import { parseArgs, requestJson, sleep, writeJsonFile } from './utils.mjs';

const args = parseArgs();

const url = String(args.url || process.env.HEALTH_URL || '').trim();
const expectedService = String(args.service || process.env.EXPECTED_SERVICE || '').trim();
const expectedCommitSha = String(
  args['expect-sha'] || process.env.EXPECTED_COMMIT_SHA || ''
).trim();
const requiredStatus = String(
  args.status || process.env.REQUIRED_STATUS || 'healthy'
).trim();
const timeoutMs = Number(args.timeout || process.env.HEALTH_TIMEOUT_MS || 300000);
const intervalMs = Number(args.interval || process.env.HEALTH_INTERVAL_MS || 5000);
const artifactPath = String(args.artifact || process.env.HEALTH_ARTIFACT_PATH || '').trim();

if (!url) {
  console.error('FAIL health wait: HEALTH_URL or --url is required.');
  process.exit(1);
}

const startedAt = Date.now();
let lastResponse = null;

const isCommitMatch = (actualCommitSha, targetCommitSha) => {
  if (!targetCommitSha) {
    return true;
  }

  if (!actualCommitSha) {
    return false;
  }

  return (
    actualCommitSha === targetCommitSha ||
    actualCommitSha.startsWith(targetCommitSha) ||
    targetCommitSha.startsWith(actualCommitSha)
  );
};

while (Date.now() - startedAt <= timeoutMs) {
  try {
    const response = await requestJson(url, {
      headers: {
        Accept: 'application/json',
      },
    });
    lastResponse = response;

    if (response.ok && response.body && typeof response.body === 'object') {
      const statusMatch = String(response.body.status || '').toLowerCase() === requiredStatus;
      const serviceMatch = expectedService
        ? String(response.body.service || '').toLowerCase() === expectedService.toLowerCase()
        : true;
      const commitMatch = isCommitMatch(response.body.commitSha, expectedCommitSha);

      if (statusMatch && serviceMatch && commitMatch) {
        const payload = {
          status: 'PASS',
          url,
          requiredStatus,
          expectedService,
          expectedCommitSha,
          response: response.body,
        };

        writeJsonFile(artifactPath, payload);
        console.log(JSON.stringify(payload, null, 2));
        process.exit(0);
      }
    }
  } catch (error) {
    lastResponse = {
      ok: false,
      status: 0,
      statusText: error.message,
      body: null,
    };
  }

  await sleep(intervalMs);
}

const failurePayload = {
  status: 'FAIL',
  url,
  requiredStatus,
  expectedService,
  expectedCommitSha,
  lastResponse,
};

writeJsonFile(artifactPath, failurePayload);
console.error(JSON.stringify(failurePayload, null, 2));
process.exit(1);
