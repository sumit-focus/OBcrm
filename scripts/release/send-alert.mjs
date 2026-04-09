#!/usr/bin/env node
import { parseArgs, normalizeBoolean } from './utils.mjs';

const args = parseArgs();

const webhookUrl = String(args.webhook || process.env.ALERT_WEBHOOK_URL || '').trim();
const title = String(args.title || process.env.ALERT_TITLE || 'Release Alert').trim();
const level = String(args.level || process.env.ALERT_LEVEL || 'info').trim().toUpperCase();
const message = String(args.message || process.env.ALERT_MESSAGE || '').trim();
const failSilently = normalizeBoolean(
  args['fail-silently'] || process.env.ALERT_FAIL_SILENTLY,
  true
);

if (!webhookUrl || !message) {
  if (failSilently) {
    console.log('INFO alert skipped because ALERT_WEBHOOK_URL or ALERT_MESSAGE was not provided.');
    process.exit(0);
  }

  console.error('FAIL alert: ALERT_WEBHOOK_URL and ALERT_MESSAGE are required.');
  process.exit(1);
}

const payload = {
  text: `[${level}] ${title}\n${message}`,
};

try {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Webhook returned ${response.status} ${response.statusText}`);
  }

  console.log(`PASS alert sent: ${title}`);
} catch (error) {
  if (failSilently) {
    console.log(`INFO alert failed but was not treated as fatal: ${error.message}`);
    process.exit(0);
  }

  console.error(`FAIL alert: ${error.message}`);
  process.exit(1);
}
