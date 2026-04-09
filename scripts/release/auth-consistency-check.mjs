#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, repoRoot } from './utils.mjs';

const args = parseArgs();
const backendDir = path.resolve(
  repoRoot,
  String(args.backendDir || process.env.BACKEND_DIR || 'Backend')
);

const allowedCookieFiles = new Set([
  path.resolve(backendDir, 'src/modules/auth/auth.cookie.js'),
]);

const ignoredDirectories = new Set(['node_modules', '.git', 'coverage']);
const findings = [];

const walk = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) {
      continue;
    }

    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(absolutePath);
      continue;
    }

    if (!entry.isFile() || !absolutePath.endsWith('.js')) {
      continue;
    }

    const content = fs.readFileSync(absolutePath, 'utf8');
    const hasCookieMutation =
      /res\.cookie\s*\(/.test(content) || /(?:res\.)?clearCookie\s*\(/.test(content);

    if (hasCookieMutation && !allowedCookieFiles.has(absolutePath)) {
      findings.push(path.relative(repoRoot, absolutePath));
    }
  }
};

try {
  walk(backendDir);

  if (findings.length > 0) {
    throw new Error(
      `Only Backend/src/modules/auth/auth.cookie.js may mutate auth cookies. Offending files: ${findings.join(
        ', '
      )}`
    );
  }

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        checkedDirectory: path.relative(repoRoot, backendDir),
        allowedCookieFiles: Array.from(allowedCookieFiles).map((filePath) =>
          path.relative(repoRoot, filePath)
        ),
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(`FAIL auth consistency: ${error.message}`);
  process.exit(1);
}
