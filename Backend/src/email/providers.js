// Email provider adapters. Each adapter takes a normalized payload
//   { from, to, replyTo, subject, html, text, headers, attachments, tags, metadata }
// and returns a normalized result
//   { provider, messageId, accepted, rejected, raw }
//
// Adapters are loaded lazily so the SDKs are only required when configured.

const structuredLogger = require('../observability/structuredLogger');

const normalizeRecipientList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((entry) => String(entry).trim()).filter(Boolean);
  return String(value)
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
};

// ─── SMTP (existing, via Nodemailer transporter held by EmailService) ────────
const smtpAdapter = async (payload) => {
  // Reuse the legacy EmailService transport so SMTP retains its existing retry / verify
  // logic. Lazy-require to avoid circular load.
  // eslint-disable-next-line global-require
  const EmailService = require('../../utils/EmailService');
  const result = await EmailService._dispatchMail({
    to: payload.to,
    operation: payload.operation || 'dispatch',
    successLogLabel: payload.successLogLabel || '[email] Message dispatched',
    failureLogLabel: payload.failureLogLabel || '[email] Message delivery failed',
    mailOptions: {
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      replyTo: payload.replyTo,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      attachments: payload.attachments,
      headers: payload.headers,
    },
  });
  return {
    provider: 'smtp',
    messageId: result?.messageId || null,
    accepted: result?.accepted || [],
    rejected: result?.rejected || [],
    raw: result,
  };
};

// ─── SendGrid ────────────────────────────────────────────────────────────────
const sendgridAdapter = async (payload) => {
  let sg = null;
  try {
    sg = require('@sendgrid/mail');
  } catch (error) {
    throw new Error('SendGrid adapter requires @sendgrid/mail (npm install @sendgrid/mail)');
  }
  if (!process.env.SENDGRID_API_KEY) {
    throw new Error('SENDGRID_API_KEY is not set');
  }
  sg.setApiKey(process.env.SENDGRID_API_KEY);

  const message = {
    from: payload.from,
    to: normalizeRecipientList(payload.to),
    replyTo: payload.replyTo || undefined,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
    customArgs: {
      ...(payload.metadata || {}),
      operation: payload.operation || 'dispatch',
    },
    categories: payload.tags || undefined,
    headers: payload.headers || undefined,
    attachments: (payload.attachments || []).map((attachment) => ({
      content: attachment.content,
      filename: attachment.filename,
      type: attachment.contentType,
      disposition: 'attachment',
    })),
  };

  const [response] = await sg.send(message, false);
  return {
    provider: 'sendgrid',
    messageId: response?.headers?.['x-message-id'] || null,
    accepted: message.to,
    rejected: [],
    raw: { statusCode: response?.statusCode },
  };
};

// ─── Postmark ────────────────────────────────────────────────────────────────
const postmarkAdapter = async (payload) => {
  let postmark = null;
  try {
    postmark = require('postmark');
  } catch (error) {
    throw new Error('Postmark adapter requires postmark (npm install postmark)');
  }
  if (!process.env.POSTMARK_API_TOKEN) {
    throw new Error('POSTMARK_API_TOKEN is not set');
  }
  const client = new postmark.ServerClient(process.env.POSTMARK_API_TOKEN);

  const recipients = normalizeRecipientList(payload.to).join(',');
  const message = {
    From: payload.from,
    To: recipients,
    ReplyTo: payload.replyTo || undefined,
    Subject: payload.subject,
    HtmlBody: payload.html,
    TextBody: payload.text,
    Tag: Array.isArray(payload.tags) ? payload.tags[0] : undefined,
    Metadata: payload.metadata || undefined,
    MessageStream: process.env.POSTMARK_MESSAGE_STREAM || 'outbound',
    Attachments: (payload.attachments || []).map((attachment) => ({
      Name: attachment.filename,
      Content: attachment.content,
      ContentType: attachment.contentType,
    })),
  };

  const result = await client.sendEmail(message);
  return {
    provider: 'postmark',
    messageId: result?.MessageID || null,
    accepted: recipients ? [recipients] : [],
    rejected: result?.ErrorCode ? [recipients] : [],
    raw: result,
  };
};

const ADAPTERS = {
  smtp: smtpAdapter,
  sendgrid: sendgridAdapter,
  postmark: postmarkAdapter,
};

const getProviderName = () => {
  const configured = String(process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (configured && ADAPTERS[configured]) return configured;
  // Auto-select: if the API key for sendgrid/postmark is set, prefer that. Otherwise SMTP.
  if (process.env.SENDGRID_API_KEY) return 'sendgrid';
  if (process.env.POSTMARK_API_TOKEN) return 'postmark';
  return 'smtp';
};

const dispatch = async (payload) => {
  const providerName = getProviderName();
  const adapter = ADAPTERS[providerName];
  if (!adapter) {
    throw new Error(`Unsupported email provider: ${providerName}`);
  }
  try {
    const result = await adapter(payload);
    structuredLogger.info({
      msg: 'email_dispatched',
      provider: result.provider,
      messageId: result.messageId,
      operation: payload.operation || 'dispatch',
    });
    return result;
  } catch (error) {
    structuredLogger.error({
      msg: 'email_dispatch_failed',
      provider: providerName,
      operation: payload.operation || 'dispatch',
      error: { message: error.message, stack: error.stack },
    });
    throw error;
  }
};

module.exports = {
  getProviderName,
  dispatch,
};
