import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const repoRoot = path.resolve(__dirname, '..', '..');

export const parseArgs = (argv = process.argv.slice(2)) =>
  argv.reduce((accumulator, argument) => {
    if (!argument.startsWith('--')) {
      accumulator._.push(argument);
      return accumulator;
    }

    const [rawKey, rawValue] = argument.slice(2).split('=');
    const key = rawKey.trim();
    const value = typeof rawValue === 'undefined' ? 'true' : rawValue;
    accumulator[key] = value;
    return accumulator;
  }, { _: [] });

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const normalizeBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  const normalizedValue = String(value || '')
    .trim()
    .toLowerCase();

  if (!normalizedValue) {
    return fallback;
  }

  if (['true', '1', 'yes', 'on'].includes(normalizedValue)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalizedValue)) {
    return false;
  }

  return fallback;
};

export const isPlaceholderValue = (value = '') =>
  /your-|example\.com|replace_|changeme|placeholder|dummy/i.test(String(value || '').trim());

export const requestJson = async (url, options = {}) => {
  const response = await fetch(url, options);
  const text = await response.text();

  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch (error) {
      body = text;
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    body,
  };
};

export const writeJsonFile = (targetPath, data) => {
  if (!targetPath) {
    return;
  }

  const absoluteTargetPath = path.isAbsolute(targetPath)
    ? targetPath
    : path.resolve(repoRoot, targetPath);

  fs.mkdirSync(path.dirname(absoluteTargetPath), { recursive: true });
  fs.writeFileSync(absoluteTargetPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
};

export const getCurrentGitSha = (fallback = '') => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
    }).trim();
  } catch (error) {
    return fallback;
  }
};

export const getLatestStableTag = () => {
  try {
    const output = execFileSync(
      'git',
      ['tag', '--list', 'prod-*', '--sort=-creatordate'],
      {
        cwd: repoRoot,
        encoding: 'utf8',
      }
    ).trim();

    return output ? output.split(/\r?\n/)[0] : '';
  } catch (error) {
    return '';
  }
};

export const getStableTags = () => {
  try {
    const output = execFileSync(
      'git',
      ['tag', '--list', 'prod-*', '--sort=-creatordate'],
      {
        cwd: repoRoot,
        encoding: 'utf8',
      }
    ).trim();

    return output ? output.split(/\r?\n/).filter(Boolean) : [];
  } catch (error) {
    return [];
  }
};

export const resolveGitRefToSha = (ref) => {
  const normalizedRef = String(ref || '').trim();
  if (!normalizedRef) {
    throw new Error('A git ref or SHA is required.');
  }

  return execFileSync('git', ['rev-parse', normalizedRef], {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim();
};
