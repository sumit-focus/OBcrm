import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const frontendRoot = process.cwd();
const standaloneDir = path.join(frontendRoot, '.next', 'standalone');

const resolveStandaloneServerPath = () => {
  const candidatePaths = [
    path.join(standaloneDir, 'server.js'),
    path.join(standaloneDir, path.basename(frontendRoot), 'server.js'),
  ];

  return candidatePaths.find((candidatePath) => fs.existsSync(candidatePath)) || '';
};

const serverPath = resolveStandaloneServerPath();

if (!serverPath) {
  console.error(
    '[start-standalone] Missing a standalone server entrypoint. Run `npm run build` in Frontend first.'
  );
  process.exit(1);
}

const child = spawn(process.execPath, [serverPath, ...process.argv.slice(2)], {
  cwd: path.dirname(serverPath),
  env: process.env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});

child.on('error', (error) => {
  console.error(error);
  process.exit(1);
});
