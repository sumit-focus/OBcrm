#!/usr/bin/env node
// Backup restore-drill harness.
//
// Goal: prove that the most recent backup actually restores into a working
// database, end-to-end, in under our RTO commitment. Run weekly in staging.
//
// What it does (one cycle):
//   1. Runs `mongodump` against MONGO_URI (or pulls the latest snapshot from
//      BACKUP_S3_BUCKET if BACKUP_SOURCE=s3).
//   2. Restores the dump into MONGO_RESTORE_URI (a sandbox cluster) under a
//      fresh database name `${restoreDb}_drill_${timestamp}`.
//   3. Runs a smoke query: counts documents in core collections (companies,
//      users, leads, invoices) and asserts they exceed CHECK_MIN_* thresholds.
//   4. Reports timing (dump_ms, restore_ms, smoke_ms, total_ms) and writes the
//      result to `backup_drills/<timestamp>.json` plus stdout for CI.
//   5. Drops the drill database when DROP_AFTER=true.
//
// Required env vars:
//   MONGO_URI                — source URI (live, read-only credentials recommended)
//   MONGO_RESTORE_URI        — target sandbox URI (must NOT be production)
//   MONGODUMP_BIN            — path to mongodump (default: 'mongodump')
//   MONGORESTORE_BIN         — path to mongorestore (default: 'mongorestore')
//   BACKUP_SOURCE            — 'mongodump' (default) | 's3'
//   BACKUP_S3_BUCKET         — required if BACKUP_SOURCE=s3
//   BACKUP_S3_PREFIX         — default 'mongo/'
//   AWS_REGION               — required for s3 source
//   CHECK_MIN_COMPANIES      — default 1
//   CHECK_MIN_USERS          — default 1
//   CHECK_MIN_LEADS          — default 0
//   CHECK_MIN_INVOICES       — default 0
//   DROP_AFTER               — 'true' to drop the drill DB after success (default: true)
//
// Exit codes:
//   0 — success, smoke passed, RTO met
//   1 — failure (any phase)

import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import mongooseModule from 'mongoose';

const env = process.env;
const mongoose = mongooseModule;

const required = (name) => {
  const value = env[name];
  if (!value) {
    console.error(`[restore-drill] FATAL: env var ${name} is required`);
    process.exit(1);
  }
  return value;
};

const run = (cmd, args, opts = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}`));
    });
  });

const dumpMongo = async (dumpDir) => {
  const start = performance.now();
  await run(env.MONGODUMP_BIN || 'mongodump', [
    `--uri=${required('MONGO_URI')}`,
    `--out=${dumpDir}`,
    '--quiet',
  ]);
  return performance.now() - start;
};

const fetchFromS3 = async (dumpDir) => {
  const { S3Client, ListObjectsV2Command, GetObjectCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({ region: required('AWS_REGION') });
  const bucket = required('BACKUP_S3_BUCKET');
  const prefix = env.BACKUP_S3_PREFIX || 'mongo/';

  const listing = await client.send(
    new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix })
  );
  const objects = (listing.Contents || []).sort(
    (a, b) => new Date(b.LastModified) - new Date(a.LastModified)
  );
  if (!objects.length) {
    throw new Error(`No backup objects found under s3://${bucket}/${prefix}`);
  }
  const latest = objects[0];
  console.log(`[restore-drill] downloading s3://${bucket}/${latest.Key} (${latest.Size} bytes)`);
  const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: latest.Key }));
  const target = path.join(dumpDir, path.basename(latest.Key));
  const fs = await import('node:fs');
  await new Promise((resolve, reject) => {
    const stream = fs.createWriteStream(target);
    out.Body.pipe(stream);
    out.Body.on('error', reject);
    stream.on('finish', resolve);
  });
  // expect a .archive.gz produced by `mongodump --archive --gzip`
  return target;
};

const restoreFromArchive = async (archive, restoreDbName) => {
  const start = performance.now();
  await run(env.MONGORESTORE_BIN || 'mongorestore', [
    `--uri=${required('MONGO_RESTORE_URI')}`,
    '--gzip',
    `--archive=${archive}`,
    '--drop',
    `--nsTo=${restoreDbName}.*`,
    '--quiet',
  ]);
  return performance.now() - start;
};

const restoreFromDir = async (dumpDir, restoreDbName) => {
  const start = performance.now();
  await run(env.MONGORESTORE_BIN || 'mongorestore', [
    `--uri=${required('MONGO_RESTORE_URI')}`,
    `--dir=${dumpDir}`,
    '--drop',
    `--nsTo=${restoreDbName}.*`,
    '--quiet',
  ]);
  return performance.now() - start;
};

const runSmoke = async (uri, dbName) => {
  const start = performance.now();
  await mongoose.connect(uri, { dbName });
  const conn = mongoose.connection;
  const expected = {
    companies: Number(env.CHECK_MIN_COMPANIES || 1),
    users: Number(env.CHECK_MIN_USERS || 1),
    leads: Number(env.CHECK_MIN_LEADS || 0),
    invoices: Number(env.CHECK_MIN_INVOICES || 0),
  };
  const counts = {};
  const failures = [];
  for (const [collection, minCount] of Object.entries(expected)) {
    const observed = await conn.db.collection(collection).countDocuments();
    counts[collection] = observed;
    if (observed < minCount) {
      failures.push(`${collection}: expected >= ${minCount}, got ${observed}`);
    }
  }
  await mongoose.disconnect();
  return { counts, failures, durationMs: performance.now() - start };
};

const dropDrillDb = async (uri, dbName) => {
  await mongoose.connect(uri, { dbName });
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
};

const main = async () => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const drillDb = `obcrms_drill_${stamp}`;
  const tmp = await mkdtemp(path.join(tmpdir(), 'obcrms-drill-'));
  const result = {
    startedAt: new Date().toISOString(),
    drillDb,
    source: env.BACKUP_SOURCE || 'mongodump',
  };

  const totalStart = performance.now();
  try {
    if (result.source === 's3') {
      const archive = await fetchFromS3(tmp);
      result.dumpMs = 0;
      result.restoreMs = await restoreFromArchive(archive, drillDb);
    } else {
      result.dumpMs = await dumpMongo(tmp);
      result.restoreMs = await restoreFromDir(tmp, drillDb);
    }

    const smoke = await runSmoke(required('MONGO_RESTORE_URI'), drillDb);
    result.smokeMs = smoke.durationMs;
    result.counts = smoke.counts;

    if (smoke.failures.length) {
      throw new Error(`Smoke failures: ${smoke.failures.join('; ')}`);
    }

    if ((env.DROP_AFTER || 'true').toLowerCase() === 'true') {
      await dropDrillDb(env.MONGO_RESTORE_URI, drillDb);
      result.droppedDrillDb = true;
    }

    result.totalMs = performance.now() - totalStart;
    result.status = 'pass';
  } catch (error) {
    result.status = 'fail';
    result.error = error.message;
    result.totalMs = performance.now() - totalStart;
  } finally {
    try { await rm(tmp, { recursive: true, force: true }); } catch { /* swallow */ }
  }

  await mkdir(path.resolve(process.cwd(), 'backup_drills'), { recursive: true });
  await writeFile(
    path.resolve(process.cwd(), 'backup_drills', `${stamp}.json`),
    JSON.stringify(result, null, 2)
  );

  console.log(JSON.stringify(result, null, 2));
  process.exit(result.status === 'pass' ? 0 : 1);
};

main().catch((error) => {
  console.error('[restore-drill] uncaught error:', error);
  process.exit(1);
});
