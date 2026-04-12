#!/usr/bin/env node
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs, repoRoot, requestJson, sleep } from './utils.mjs';

const require = createRequire(import.meta.url);

const args = parseArgs();
const port = Number(args.port || process.env.BACKEND_BOOTCHECK_PORT || 5010);
const startupTimeoutMs = Number(
  args.timeout || process.env.BACKEND_BOOTCHECK_TIMEOUT_MS || 90000
);
const healthUrl = `http://127.0.0.1:${port}/health`;

process.env.NODE_ENV = 'production';
process.env.PORT = String(port);
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'release-ci-jwt-secret-12345678901234567890';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'https://preview.invalid';
process.env.ALLOW_MONGOLESS_STARTUP = process.env.ALLOW_MONGOLESS_STARTUP || 'true';
process.env.MONGO_URI = process.env.MONGO_URI || '';
process.env.SMTP_HOST = process.env.SMTP_HOST || 'smtp.release-check.invalid';
process.env.SMTP_PORT = process.env.SMTP_PORT || '587';
process.env.SMTP_USER = process.env.SMTP_USER || 'release-check@trusteducation.invalid';
process.env.SMTP_PASS = process.env.SMTP_PASS || 'release-check-password';
process.env.EMAIL_FROM =
  process.env.EMAIL_FROM || 'Trust Education Release Check <release-check@trusteducation.invalid>';

const { loadEnv } = require(path.resolve(repoRoot, 'Backend', 'src', 'config', 'loadEnv.js'));
const { createApp } = require(path.resolve(repoRoot, 'Backend', 'src', 'app', 'createApp.js'));

const logChunks = [];
const originalConsoleError = console.error;
console.error = (...messages) => {
  logChunks.push(messages.map((message) => String(message)).join(' '));
  if (logChunks.length > 60) {
    logChunks.shift();
  }
  originalConsoleError(...messages);
};

let server;
let exitCode = 1;
let passed = false;

try {
  const { NODE_ENV, PORT } = loadEnv();
  const { app } = createApp({ nodeEnv: NODE_ENV });
  server = app.listen(PORT);

  const startedAt = Date.now();
  while (Date.now() - startedAt <= startupTimeoutMs) {
    try {
      const response = await requestJson(healthUrl, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (
        response.ok &&
        response.body &&
        ['healthy', 'warning'].includes(String(response.body.status || '').toLowerCase())
      ) {
        console.log(
          JSON.stringify(
            {
              status: 'PASS',
              healthUrl,
              response: response.body,
            },
            null,
            2
          )
        );
        passed = true;
        exitCode = 0;
        break;
      }
    } catch (error) {
      // Wait for the process to finish booting.
    }

    await sleep(1000);
  }

  if (!passed) {
    console.error(
      `FAIL backend startup check: health endpoint did not become ready within ${startupTimeoutMs}ms\n${logChunks.join(
        '\n'
      )}`
    );
  }
} catch (error) {
  console.error(`FAIL backend startup check: ${error.message}`);
} finally {
  if (server) {
    await new Promise((resolve) => {
      server.close(resolve);
    });
  }
}

process.exitCode = exitCode;
