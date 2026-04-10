#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, repoRoot } from './utils.mjs';

const args = parseArgs();
const nextDirectory = path.resolve(
  repoRoot,
  String(args.nextDir || process.env.FRONTEND_NEXT_DIR || 'Frontend/.next')
);

const manifestPath = path.join(nextDirectory, 'server', 'app-paths-manifest.json');
const routesManifestPath = path.join(nextDirectory, 'routes-manifest.json');

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const requiredAppRoutes = [
  '/api/release/health',
  '/login',
  '/platform/dashboard',
  '/platform/tenants',
  '/tenant/dashboard',
  '/tenant/follow-ups',
  '/tenant/pipeline',
  '/tenant/settings/followup-rules',
  '/tenant/users',
];

const requiredRedirects = [
  ['/superadmin', '/platform/dashboard'],
  ['/super-admin', '/platform/dashboard'],
  ['/owner/roles', '/platform/settings?panel=roles'],
  ['/admin/users', '/tenant/users'],
  ['/dashboard', '/tenant/dashboard'],
];

try {
  assert(fs.existsSync(manifestPath), `Missing build manifest: ${manifestPath}`);
  assert(fs.existsSync(routesManifestPath), `Missing routes manifest: ${routesManifestPath}`);

  const appPathsManifest = readJson(manifestPath);
  const routesManifest = readJson(routesManifestPath);

  const availableRoutes = new Set(
    Object.keys(appPathsManifest).map((route) =>
      route
        .replace(/\/page$/, '')
        .replace(/\/route$/, '')
        .replace(/^$/, '/')
    )
  );

  const missingRoutes = requiredAppRoutes.filter((route) => !availableRoutes.has(route));
  assert(
    missingRoutes.length === 0,
    `Critical app routes are missing from the Next build output: ${missingRoutes.join(', ')}`
  );

  const redirects = Array.isArray(routesManifest.redirects) ? routesManifest.redirects : [];
  const missingRedirects = requiredRedirects.filter(
    ([source, destination]) =>
      !redirects.some(
        (redirect) =>
          redirect.source === source && String(redirect.destination || '') === destination
      )
  );

  assert(
    missingRedirects.length === 0,
    `Critical redirects are missing: ${missingRedirects
      .map(([source, destination]) => `${source} -> ${destination}`)
      .join(', ')}`
  );

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        routeCount: availableRoutes.size,
        auditedRoutes: requiredAppRoutes,
        auditedRedirects: requiredRedirects.map(([source, destination]) => ({
          source,
          destination,
        })),
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(`FAIL route audit: ${error.message}`);
  process.exit(1);
}
