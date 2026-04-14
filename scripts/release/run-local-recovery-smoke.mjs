#!/usr/bin/env node
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseArgs, repoRoot, requestJson, sleep, writeJsonFile } from './utils.mjs';

const execFileAsync = promisify(execFile);
const args = parseArgs();

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const nodeCommand = process.execPath;
const backendPort = Number(args['backend-port'] || process.env.LOCAL_BACKEND_PORT || 5001);
const frontendPort = Number(args['frontend-port'] || process.env.LOCAL_FRONTEND_PORT || 3010);
const startupTimeoutMs = Number(args.timeout || process.env.LOCAL_SMOKE_TIMEOUT_MS || 120000);
const artifactPath = String(
  args.artifact || process.env.LOCAL_SMOKE_ARTIFACT_PATH || '.qa-logs/local-recovery-smoke.json'
).trim();

const superAdminEmail = String(
  args.email || process.env.QA_SUPERADMIN_EMAIL || 'platform.owner@trusteducationdemo.com'
).trim();
const superAdminPassword = String(
  args.password || process.env.QA_SUPERADMIN_PASSWORD || 'Trust@2026!'
).trim();
const staffEmail = String(
  args['staff-email'] || process.env.QA_STAFF_EMAIL || 'counsellor@trusteducationdemo.com'
).trim();
const staffPassword = String(
  args['staff-password'] || process.env.QA_STAFF_PASSWORD || 'Trust@2026!'
).trim();
const backendUrl = `http://127.0.0.1:${backendPort}`;
const frontendUrl = `http://127.0.0.1:${frontendPort}`;
const qaLogDir = path.resolve(repoRoot, '.qa-logs');

fs.mkdirSync(qaLogDir, { recursive: true });

const processes = [];

const logArtifact = {
  status: 'FAIL',
  backendUrl,
  frontendUrl,
  steps: [],
};

const logStep = (name, detail = {}) => {
  logArtifact.steps.push({
    name,
    ...detail,
  });
};

const createLogStream = (targetPath) =>
  fs.createWriteStream(path.resolve(repoRoot, targetPath), {
    flags: 'w',
  });

const normalizeOrigin = (value = '') => String(value || '').trim().replace(/\/+$/, '');
const mergeOriginList = (...valueGroups) =>
  [...new Set(valueGroups.flatMap((group) =>
    String(group || '')
      .split(',')
      .map((value) => normalizeOrigin(value))
      .filter(Boolean)
  ))].join(',');

const assertPortAvailable = (port, label) =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();

    probe.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        reject(
          new Error(
            `${label} port ${port} is already in use. Stop stale servers or choose a different --${label.toLowerCase().replace(/\s+/g, '-')} port before running local recovery smoke.`
          )
        );
        return;
      }

      reject(error);
    });

    probe.once('listening', () => {
      probe.close((closeError) => {
        if (closeError) {
          reject(closeError);
          return;
        }

        resolve();
      });
    });

    probe.listen(port, '127.0.0.1');
  });

const quoteWindowsArgument = (value) => {
  const normalizedValue = String(value ?? '');
  if (!/[ \t"&()^<>|]/.test(normalizedValue)) {
    return normalizedValue;
  }

  return `"${normalizedValue.replace(/"/g, '\\"')}"`;
};

const resolveSpawnTarget = (command, commandArgs) => {
  if (process.platform !== 'win32' || !/\.(cmd|bat)$/i.test(command)) {
    return {
      command,
      commandArgs,
    };
  }

  const normalizedArgs = [quoteWindowsArgument(command), ...commandArgs.map(quoteWindowsArgument)];
  return {
    command: 'cmd.exe',
    commandArgs: ['/d', '/s', '/c', normalizedArgs.join(' ')],
  };
};

const spawnProcess = ({ name, command, commandArgs, env = {}, stdoutPath, stderrPath }) => {
  const spawnTarget = resolveSpawnTarget(command, commandArgs);
  const stdoutStream = createLogStream(stdoutPath);
  const stderrStream = createLogStream(stderrPath);

  const child = spawn(spawnTarget.command, spawnTarget.commandArgs, {
    cwd: repoRoot,
    env: {
      ...process.env,
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  child.stdout.pipe(stdoutStream);
  child.stderr.pipe(stderrStream);

  processes.push({
    name,
    child,
    stdoutStream,
    stderrStream,
  });

  return child;
};

const waitForHealthyUrl = async (url, label) => {
  const startedAt = Date.now();

  while (Date.now() - startedAt <= startupTimeoutMs) {
    try {
      const response = await requestJson(url, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (response.ok) {
        logStep(label, {
          status: 'PASS',
          url,
          response: response.body,
        });
        return response.body;
      }
    } catch (error) {
      // Keep polling until the timeout elapses.
    }

    await sleep(1000);
  }

  throw new Error(`${label} did not become ready within ${startupTimeoutMs}ms (${url})`);
};

const runCommand = async ({ name, command, commandArgs, env = {} }) => {
  const spawnTarget = resolveSpawnTarget(command, commandArgs);
  const child = spawn(spawnTarget.command, spawnTarget.commandArgs, {
    cwd: repoRoot,
    env: {
      ...process.env,
      ...env,
    },
    stdio: 'pipe',
    windowsHide: true,
  });

  let stdout = '';
  let stderr = '';

  child.stdout.on('data', (chunk) => {
    stdout += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', resolve);
  });

  if (exitCode !== 0) {
    throw new Error(`${name} failed with exit code ${exitCode}\n${stderr || stdout}`);
  }

  logStep(name, {
    status: 'PASS',
    stdout: stdout.trim(),
  });

  return stdout.trim();
};

const stopProcess = async ({ name, child, stdoutStream, stderrStream }) => {
  try {
    if (child.exitCode === null) {
      if (process.platform === 'win32') {
        await execFileAsync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
      } else {
        child.kill('SIGTERM');
      }
    }
  } catch (error) {
    logStep(`${name}-stop`, {
      status: 'WARN',
      message: error.message,
    });
  } finally {
    stdoutStream.end();
    stderrStream.end();
  }
};

try {
  await assertPortAvailable(backendPort, 'Backend');
  await assertPortAvailable(frontendPort, 'Frontend');

  await runCommand({
    name: 'frontend-build',
    command: npmCommand,
    commandArgs: ['--prefix', 'Frontend', 'run', 'build'],
    env: {
      NEXT_PUBLIC_API_URL: `${backendUrl}/api`,
      REACT_APP_API_URL: `${backendUrl}/api`,
    },
  });

  const backendProcess = spawnProcess({
    name: 'backend',
    command: npmCommand,
    commandArgs: ['--prefix', 'Backend', 'start'],
    env: {
      PORT: String(backendPort),
      FRONTEND_URL: frontendUrl,
      FRONTEND_URLS: mergeOriginList(process.env.FRONTEND_URLS, process.env.FRONTEND_URL, frontendUrl),
      SOCKET_ORIGIN: normalizeOrigin(process.env.SOCKET_ORIGIN || frontendUrl) || frontendUrl,
    },
    stdoutPath: '.qa-logs/backend.runtime.out.log',
    stderrPath: '.qa-logs/backend.runtime.err.log',
  });

  await waitForHealthyUrl(`${backendUrl}/health`, 'backend-health');

  const frontendProcess = spawnProcess({
    name: 'frontend',
    command: npmCommand,
    commandArgs: ['--prefix', 'Frontend', 'start', '--', '--port', String(frontendPort)],
    env: {
      PORT: String(frontendPort),
    },
    stdoutPath: '.qa-logs/frontend.runtime.out.log',
    stderrPath: '.qa-logs/frontend.runtime.err.log',
  });

  await waitForHealthyUrl(`${frontendUrl}/api/release/health`, 'frontend-health');

  await runCommand({
    name: 'api-smoke',
    command: nodeCommand,
    commandArgs: [
      path.resolve(repoRoot, 'scripts', 'release', 'smoke-api.mjs'),
      `--url=${backendUrl}/api`,
      `--email=${superAdminEmail}`,
      `--password=${superAdminPassword}`,
      `--staff-email=${staffEmail}`,
      `--staff-password=${staffPassword}`,
      '--artifact=.qa-logs/api-smoke.json',
    ],
  });

  await runCommand({
    name: 'web-smoke',
    command: npmCommand,
    commandArgs: ['--prefix', 'Frontend', 'run', 'test:e2e'],
    env: {
      BASE_URL: frontendUrl,
      QA_FRONTEND_URL: frontendUrl,
      QA_API_URL: `${backendUrl}/api`,
      NEXT_PUBLIC_API_URL: `${backendUrl}/api`,
      QA_SUPERADMIN_EMAIL: superAdminEmail,
      QA_SUPERADMIN_PASSWORD: superAdminPassword,
      QA_TENANT_ADMIN_EMAIL: 'tenant.admin@trusteducationdemo.com',
      QA_TENANT_ADMIN_PASSWORD: 'Trust@2026!',
    },
  });

  logArtifact.status = 'PASS';
  writeJsonFile(artifactPath, logArtifact);
  console.log(JSON.stringify(logArtifact, null, 2));
} catch (error) {
  logArtifact.status = 'FAIL';
  logArtifact.message = error.message;
  writeJsonFile(artifactPath, logArtifact);
  console.error(JSON.stringify(logArtifact, null, 2));
  process.exitCode = 1;
} finally {
  while (processes.length) {
    const processEntry = processes.pop();
    await stopProcess(processEntry);
  }
}
