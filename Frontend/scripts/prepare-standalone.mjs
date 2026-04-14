import fs from 'node:fs';
import path from 'node:path';

const frontendRoot = process.cwd();
const nextDir = path.join(frontendRoot, '.next');
const standaloneDir = path.join(nextDir, 'standalone');
const staticSource = path.join(nextDir, 'static');
const publicSource = path.join(frontendRoot, 'public');

const resolveStandaloneAppRoot = () => {
  const candidateDirectories = [
    standaloneDir,
    path.join(standaloneDir, path.basename(frontendRoot)),
  ];

  const matchedDirectory = candidateDirectories.find((directoryPath) =>
    fs.existsSync(path.join(directoryPath, 'server.js'))
  );

  return matchedDirectory || '';
};

const copyDirectory = (sourcePath, targetPath, label) => {
  if (!fs.existsSync(sourcePath)) {
    return;
  }

  fs.rmSync(targetPath, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.cpSync(sourcePath, targetPath, { recursive: true });
  console.log(`[prepare-standalone] staged ${label}`);
};

const standaloneAppRoot = resolveStandaloneAppRoot();

if (!standaloneAppRoot) {
  console.error(
    '[prepare-standalone] Missing a standalone server entrypoint. Run `npm run build` in Frontend first.'
  );
  process.exit(1);
}

const staticTarget = path.join(standaloneAppRoot, '.next', 'static');
const publicTarget = path.join(standaloneAppRoot, 'public');

copyDirectory(staticSource, staticTarget, 'Next static assets');
copyDirectory(publicSource, publicTarget, 'public assets');
