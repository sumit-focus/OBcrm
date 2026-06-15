// Email-event webhook handlers. SendGrid and Postmark each POST a different
// payload shape; we normalise both into the EmailEvent collection so the rest
// of the app reads a single contract.
//
// Security: each handler verifies the provider's signature when configured.
//   SENDGRID_WEBHOOK_PUBLIC_KEY  — ECDSA verification key (base64), see
//     https://docs.sendgrid.com/for-developers/tracking-events/getting-started-event-webhook-security-features
//   POSTMARK_WEBHOOK_TOKEN       — shared secret matched against the X-Postmark-Webhook-Token header
//
// When the verification env var is missing, we ACCEPT events but mark them
// `verified: false` so an admin can spot unverified pipelines in the UI.

const crypto = require('node:crypto');
const EmailEvent = require('../models/EmailEvent');
const structuredLogger = require('../src/observability/structuredLogger');

const SENDGRID_EVENT_MAP = {
  delivered: 'delivered',
  open: 'opened',
  click: 'clicked',
  bounce: 'bounced',
  dropped: 'dropped',
  spamreport: 'spam_complaint',
  unsubscribe: 'unsubscribed',
  group_unsubscribe: 'unsubscribed',
  group_resubscribe: 'subscription_change',
  deferred: 'deferred',
};

const POSTMARK_EVENT_MAP = {
  Delivery: 'delivered',
  Open: 'opened',
  Click: 'clicked',
  Bounce: 'bounced',
  SpamComplaint: 'spam_complaint',
  SubscriptionChange: 'subscription_change',
};

const verifySendgridSignature = (req) => {
  const publicKey = process.env.SENDGRID_WEBHOOK_PUBLIC_KEY;
  if (!publicKey) return { verified: false, reason: 'no_public_key' };
  const sig = req.get('X-Twilio-Email-Event-Webhook-Signature');
  const ts = req.get('X-Twilio-Email-Event-Webhook-Timestamp');
  if (!sig || !ts || !req.rawBody) return { verified: false, reason: 'missing_headers' };

  try {
    const verifier = crypto.createVerify('SHA256');
    verifier.update(ts);
    verifier.update(req.rawBody);
    const ok = verifier.verify(
      `-----BEGIN PUBLIC KEY-----\n${publicKey}\n-----END PUBLIC KEY-----`,
      sig,
      'base64'
    );
    return { verified: ok };
  } catch (error) {
    return { verified: false, reason: 'signature_error' };
  }
};

const verifyPostmarkToken = (req) => {
  const token = process.env.POSTMARK_WEBHOOK_TOKEN;
  if (!token) return { verified: false, reason: 'no_token' };
  const provided = req.get('X-Postmark-Webhook-Token');
  if (!provided) return { verified: false, reason: 'missing_header' };
  return { verified: provided === token };
};

const persistEvents = async (events) => {
  if (!events.length) return 0;
  try {
    const docs = await EmailEvent.insertMany(events, { ordered: false });
    return docs.length;
  } catch (error) {
    structuredLogger.error({
      msg: 'email_event_persist_failed',
      error: { message: error.message },
    });
    return 0;
  }
};

exports.sendgridEvents = async (req, res) => {
  const verification = verifySendgridSignature(req);
  if (process.env.SENDGRID_WEBHOOK_PUBLIC_KEY && !verification.verified) {
    structuredLogger.warn({ msg: 'sendgrid_webhook_unverified', reason: verification.reason });
    return res.status(401).json({ status: 'unauthorized' });
  }

  const events = Array.isArray(req.body) ? req.body : [];
  const records = events.map((event) => ({
    provider: 'sendgrid',
    eventType: SENDGRID_EVENT_MAP[String(event.event || '').toLowerCase()] || 'unknown',
    messageId: event.sg_message_id || event['smtp-id'] || null,
    recipient: event.email || null,
    occurredAt: event.timestamp ? new Date(event.timestamp * 1000) : new Date(),
    bounceCategory: event.type || null,
    reason: event.reason || null,
    metadata: {
      verified: verification.verified,
      ip: event.ip,
      url: event.url,
      categories: event.category,
      customArgs: {
        operation: event.operation,
      },
    },
    raw: event,
  }));

  await persistEvents(records);
  return res.status(202).json({ accepted: records.length });
};

exports.postmarkEvents = async (req, res) => {
  const verification = verifyPostmarkToken(req);
  if (process.env.POSTMARK_WEBHOOK_TOKEN && !verification.verified) {
    structuredLogger.warn({ msg: 'postmark_webhook_unverified', reason: verification.reason });
    return res.status(401).json({ status: 'unauthorized' });
  }

  // Postmark sends a single event per request.
  const event = req.body || {};
  const eventType = POSTMARK_EVENT_MAP[event.RecordType] || 'unknown';
  const occurredAt = event.DeliveredAt || event.ReceivedAt || event.BouncedAt || event.ReceivedAt || new Date();
  const record = {
    provider: 'postmark',
    eventType,
    messageId: event.MessageID || null,
    recipient: event.Recipient || event.Email || null,
    occurredAt: new Date(occurredAt),
    bounceCategory: event.Type || null,
    reason: event.Description || null,
    metadata: {
      verified: verification.verified,
      ip: event.OriginalLink?.OriginalLink || event.IP,
      tag: event.Tag,
      messageStream: event.MessageStream,
    },
    raw: event,
  };

  await persistEvents([record]);
  return res.status(202).json({ accepted: 1 });
};
