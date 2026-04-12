import fs from 'node:fs';
import path from 'node:path';

const frontendRoot = process.cwd();
const nextDir = path.join(frontendRoot, '.next');
const standaloneDir = path.join(nextDir, 'standalone');
const standaloneServer = path.join(standaloneDir, 'server.js');
const staticSource = path.join(nextDir, 'static');
const staticTarget = path.join(standaloneDir, '.next', 'static');
const publicSource = path.join(frontendRoot, 'public');
const publicTarget = path.join(standaloneDir, 'public');

const copyDirectory = (sourcePath, targetPath, label) => {
  if (!fs.existsSync(sourcePath)) {
    return;
  }

  fs.rmSync(targetPath, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.cpSync(sourcePath, targetPath, { recursive: true });
  console.log(`[prepare-standalone] staged ${label}`);
};

if (!fs.existsSync(standaloneServer)) {
  console.error(
    '[prepare-standalone] Missing .next/standalone/server.js. Run `npm run build` in Frontend first.'
  );
  process.exit(1);
}

copyDirectory(staticSource, staticTarget, 'Next static assets');
copyDirectory(publicSource, publicTarget, 'public assets');
