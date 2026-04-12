const nodemailer = require('nodemailer');
const ejs = require('ejs');
const path = require('path');
const fs = require('fs');

const normalizeBoolean = (value) => ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
const RETRYABLE_SMTP_RESPONSE_CODES = new Set([421, 450, 451, 452]);
const RETRYABLE_ERROR_CODES = new Set(['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS']);
const EMAIL_ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class EmailService {
  static _extractEmailAddress(value = '') {
    const normalized = String(value || '').trim();
    if (!normalized) {
      return '';
    }

    const angleMatch = normalized.match(/<([^>]+)>/);
    return String(angleMatch ? angleMatch[1] : normalized).trim();
  }

  static _isValidEmailAddress(value = '') {
    return EMAIL_ADDRESS_PATTERN.test(EmailService._extractEmailAddress(value));
  }

  static _getDefaultMode() {
    return (process.env.NODE_ENV || 'development') === 'production' ? 'smtp' : 'json';
  }

  static _getMode() {
    const configuredMode = String(process.env.EMAIL_DELIVERY_MODE || '')
      .trim()
      .toLowerCase();

    if (['smtp', 'json', 'stream'].includes(configuredMode)) {
      return configuredMode;
    }

    const config = EmailService._getConfig();
    if (config.host && config.user && config.pass && config.from) {
      return 'smtp';
    }

    return EmailService._getDefaultMode();
  }

  static _getConfig() {
    const host = String(process.env.SMTP_HOST || process.env.EMAIL_HOST || '').trim();
    const configuredPort = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);
    const port = Number.isFinite(configuredPort) && configuredPort > 0 ? configuredPort : 587;
    const user = String(process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
    const pass = String(process.env.SMTP_PASS || process.env.EMAIL_PASS || '');
    const secure =
      typeof process.env.SMTP_SECURE !== 'undefined'
        ? normalizeBoolean(process.env.SMTP_SECURE)
        : port === 465;
    const from = String(process.env.EMAIL_FROM || user).trim();

    return {
      host,
      port,
      user,
      pass,
      secure,
      from,
    };
  }

  static _getTransportKey({ mode, config }) {
    return JSON.stringify({
      mode,
      host: config.host,
      port: config.port,
      user: config.user,
      secure: config.secure,
      from: config.from,
    });
  }

  static _maskEmailAddress(value = '') {
    const normalized = String(value || '').trim();
    if (!normalized) {
      return '';
    }

    const angleMatch = normalized.match(/<([^>]+)>/);
    const address = angleMatch ? angleMatch[1] : normalized;
    const atIndex = address.indexOf('@');

    if (atIndex <= 1) {
      return `${address.slice(0, 1)}***`;
    }

    return `${address.slice(0, 2)}***${address.slice(atIndex)}`;
  }

  static _sanitizeDeliveryInfo(info = {}) {
    const safeErrorMessage = String(info.errorMessageSafe || info.errorMessage || '').trim();

    return {
      attemptedAt:
        info.attemptedAt instanceof Date
          ? info.attemptedAt
          : info.attemptedAt
            ? new Date(info.attemptedAt)
            : new Date(),
      transportMode: String(info.transportMode || '').trim().toLowerCase(),
      messageId: String(info.messageId || '').trim(),
      response: String(info.response || '').trim(),
      accepted: Array.isArray(info.accepted) ? info.accepted : [],
      rejected: Array.isArray(info.rejected) ? info.rejected : [],
      status: String(info.status || '').trim().toLowerCase() || 'sent',
      errorCode: String(info.errorCode || '').trim(),
      errorMessageSafe: safeErrorMessage,
      errorMessage: safeErrorMessage,
    };
  }

  static _buildSafeErrorMessage(error = {}) {
    const errorCode = String(error.code || '').trim().toUpperCase();
    const responseCode = Number(error.responseCode || 0);

    if (errorCode === 'EAUTH') {
      return 'SMTP authentication failed. Check SMTP credentials, sender permissions, and EMAIL_FROM.';
    }

    if (errorCode === 'ETIMEDOUT') {
      return 'SMTP connection timed out. Check SMTP host, port, and network reachability.';
    }

    if (['ECONNECTION', 'ESOCKET', 'EDNS'].includes(errorCode)) {
      return 'SMTP connection failed. Check SMTP host, port, secure mode, and network access.';
    }

    if (RETRYABLE_SMTP_RESPONSE_CODES.has(responseCode)) {
      return 'The SMTP server temporarily rejected the message. Try resending after the cooldown window.';
    }

    if (responseCode >= 500) {
      return 'The SMTP server rejected the message. Review SMTP credentials, sender identity, and domain settings.';
    }

    if (responseCode >= 400) {
      return 'The SMTP server could not accept the message right now. Try again later or review SMTP policy limits.';
    }

    return 'Email delivery failed. Review SMTP configuration and provider readiness.';
  }

  static _sanitizeError(error = {}) {
    const safeMessage = EmailService._buildSafeErrorMessage(error);

    return {
      code: String(error.code || '').trim(),
      responseCode: Number(error.responseCode || 0) || null,
      command: String(error.command || '').trim(),
      message: safeMessage,
      transportMode: String(error.transportMode || '').trim().toLowerCase(),
      attempt: Number(error.attempt || 0) || null,
    };
  }

  static getConfigurationStatus() {
    const mode = EmailService._getMode();
    const config = EmailService._getConfig();
    const missingFields = [];
    const fromAddressConfigured = Boolean(config.from);
    const fromAddressValid = fromAddressConfigured && EmailService._isValidEmailAddress(config.from);
    const smtpConfigured =
      Boolean(config.host) &&
      Number.isFinite(config.port) &&
      config.port > 0 &&
      Boolean(config.user) &&
      Boolean(config.pass);

    if (mode === 'smtp') {
      if (!config.host) {
        missingFields.push('SMTP_HOST');
      }
      if (!config.port) {
        missingFields.push('SMTP_PORT');
      }
      if (!config.user) {
        missingFields.push('SMTP_USER');
      }
      if (!config.pass) {
        missingFields.push('SMTP_PASS');
      }
      if (!config.from) {
        missingFields.push('EMAIL_FROM');
      } else if (!fromAddressValid) {
        missingFields.push('EMAIL_FROM_FORMAT');
      }
    }

    const ready = missingFields.length === 0;
    const productionReady = mode === 'smtp' && ready;

    return {
      mode,
      config,
      missingFields,
      ready,
      supportsLiveDelivery: productionReady,
      smtpConfigured,
      fromAddressConfigured,
      fromAddressValid,
      productionReady,
      deliveryModeExplicit: Boolean(String(process.env.EMAIL_DELIVERY_MODE || '').trim()),
      secureProtocol: config.secure ? 'implicit_tls' : 'starttls_or_plain',
      message:
        missingFields.length > 0
          ? `Missing required email configuration: ${missingFields.join(', ')}`
          : `Email delivery is configured for ${mode} mode.`,
    };
  }

  static assertConfiguration() {
    const status = EmailService.getConfigurationStatus();
    if (!status.ready) {
      throw new Error(status.message);
    }

    return status;
  }

  static isConfigured() {
    return EmailService.getConfigurationStatus().ready;
  }

  static resetCache() {
    EmailService._transportBundle = null;
    EmailService._verifiedTransportKey = '';
  }

  static _createTransportBundle() {
    const config = EmailService._getConfig();
    const mode = EmailService._getMode();

    if (mode === 'json') {
      return {
        transporter: nodemailer.createTransport({
          jsonTransport: true,
        }),
        config,
        mode,
        key: EmailService._getTransportKey({ mode, config }),
      };
    }

    if (mode === 'stream') {
      return {
        transporter: nodemailer.createTransport({
          streamTransport: true,
          newline: 'unix',
          buffer: true,
        }),
        config,
        mode,
        key: EmailService._getTransportKey({ mode, config }),
      };
    }

    EmailService.assertConfiguration();

    return {
      transporter: nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.user,
          pass: config.pass,
        },
      }),
      config,
      mode,
      key: EmailService._getTransportKey({ mode, config }),
    };
  }

  static _getTransporter() {
    const nextBundle = EmailService._createTransportBundle();
    if (EmailService._transportBundle?.key === nextBundle.key) {
      return EmailService._transportBundle;
    }

    EmailService._transportBundle = nextBundle;
    EmailService._verifiedTransportKey = '';
    return nextBundle;
  }

  static _isRetryableError(error = {}) {
    if (!error) {
      return false;
    }

    if (String(error.code || '').trim().toUpperCase() === 'EAUTH') {
      return false;
    }

    if (RETRYABLE_ERROR_CODES.has(String(error.code || '').trim().toUpperCase())) {
      return true;
    }

    if (RETRYABLE_SMTP_RESPONSE_CODES.has(Number(error.responseCode || 0))) {
      return true;
    }

    return false;
  }

  static async _wait(ms) {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  static async _sendWithRetries(transporter, mailOptions, mode) {
    const maxAttempts = mode === 'smtp' ? 2 : 1;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const info = await transporter.sendMail(mailOptions);
        return info;
      } catch (error) {
        lastError = error;
        lastError.transportMode = mode;
        lastError.attempt = attempt;

        if (attempt >= maxAttempts || !EmailService._isRetryableError(lastError)) {
          throw lastError;
        }

        await EmailService._wait(300 * attempt);
      }
    }

    throw lastError;
  }

  static async verifyConnection({ force = false } = {}) {
    const { transporter, config, mode, key } = EmailService._getTransporter();

    if (mode !== 'smtp') {
      return {
        ok: true,
        skipped: true,
        mode,
      };
    }

    if (!force && EmailService._verifiedTransportKey === key) {
      return {
        ok: true,
        mode,
      };
    }

    await transporter.verify();
    EmailService._verifiedTransportKey = key;

    console.info('[email] SMTP connection verified', {
      mode,
      host: config.host,
      port: config.port,
      from: EmailService._maskEmailAddress(config.from),
    });

    return {
      ok: true,
      mode,
    };
  }

  static async reportStartupStatus({ failOnError = false, verifySmtp = true } = {}) {
    try {
      const status = EmailService.assertConfiguration();
      let smtpVerificationPassed = false;

      if (verifySmtp && status.mode === 'smtp') {
        await EmailService.verifyConnection({ force: true });
        smtpVerificationPassed = true;
      }

      const readiness = {
        emailMode: status.mode,
        smtpConfigured: status.smtpConfigured,
        smtpVerificationPassed: status.mode === 'smtp' ? smtpVerificationPassed : false,
        fromAddressConfigured: status.fromAddressConfigured,
        fromAddressValid: status.fromAddressValid,
        usingLiveSmtp: status.supportsLiveDelivery,
        secureProtocol: status.secureProtocol,
        productionReady: status.productionReady,
      };

      console.info('[email] Startup readiness', readiness);

      if (status.mode !== 'smtp') {
        console.warn('[email] Live invite delivery is disabled for this process', {
          emailMode: status.mode,
          productionReady: false,
        });
      }

      return {
        ...status,
        ...readiness,
      };
    } catch (error) {
      console.error('[email] Startup validation failed', EmailService._sanitizeError(error));
      if (failOnError) {
        throw error;
      }

      return {
        ok: false,
        error,
      };
    }
  }

  static async send({ to, subject, html, text }) {
    let mode = '';

    try {
      const { transporter, config, mode: transportMode } = EmailService._getTransporter();
      mode = transportMode;
      const info = await EmailService._sendWithRetries(
        transporter,
        {
          from: config.from,
          to,
          subject,
          html,
          text,
        },
        mode
      );

      const delivery = EmailService._sanitizeDeliveryInfo({
        ...info,
        attemptedAt: new Date(),
        transportMode: mode,
        status: 'sent',
      });

      console.info('[email] Message dispatched', {
        mode,
        to: EmailService._maskEmailAddress(to),
        messageId: delivery.messageId,
        accepted: delivery.accepted.length,
        rejected: delivery.rejected.length,
      });

      return delivery;
    } catch (error) {
      const normalizedError = EmailService._sanitizeError({
        ...error,
        transportMode: error.transportMode || mode,
      });

      console.error('[email] Message delivery failed', {
        ...normalizedError,
        to: EmailService._maskEmailAddress(to),
      });

      const wrappedError = new Error(`Email delivery failed: ${normalizedError.message}`);
      wrappedError.code = normalizedError.code;
      wrappedError.responseCode = normalizedError.responseCode;
      wrappedError.command = normalizedError.command;
      wrappedError.transportMode = normalizedError.transportMode || mode;
      wrappedError.attempt = normalizedError.attempt;
      wrappedError.errorMessageSafe = normalizedError.message;
      throw wrappedError;
    }
  }

  static async sendInvoice(to, invoiceData, pdfPath) {
    const templatePath = path.join(__dirname, '../templates/invoice_email.ejs');
    const html = fs.existsSync(templatePath)
      ? await ejs.renderFile(templatePath, invoiceData)
      : await ejs.render(
        `<!DOCTYPE html>
<html>
<body>
  <h1>Invoice #<%= invoiceNumber %></h1>
  <p>Dear <%= studentName %>,</p>
  <p>Please find your invoice attached.</p>
  <p>Total Amount Due: <%= currency %> <%= totalAmount %></p>
  <p>Due Date: <%= dueDate %></p>
  <p>Best Regards,<br><%= companyName %></p>
</body>
</html>`,
        invoiceData
      );

    let mode = '';

    try {
      const { transporter, config, mode: transportMode } = EmailService._getTransporter();
      mode = transportMode;
      const info = await EmailService._sendWithRetries(
        transporter,
        {
          from: `"${invoiceData.companyName}" <${config.from}>`,
          to,
          subject: `Invoice #${invoiceData.invoiceNumber} from ${invoiceData.companyName}`,
          html,
          attachments: [
            {
              filename: `invoice_${invoiceData.invoiceNumber}.pdf`,
              path: pdfPath,
            },
          ],
        },
        mode
      );

      console.info('[email] Invoice message dispatched', {
        mode,
        to: EmailService._maskEmailAddress(to),
        messageId: String(info.messageId || '').trim(),
      });

      return EmailService._sanitizeDeliveryInfo({
        ...info,
        attemptedAt: new Date(),
        transportMode: mode,
        status: 'sent',
      });
    } catch (error) {
      const normalizedError = EmailService._sanitizeError({
        ...error,
        transportMode: error.transportMode || mode,
      });

      console.error('[email] Invoice delivery failed', {
        ...normalizedError,
        to: EmailService._maskEmailAddress(to),
      });

      throw error;
    }
  }

  static async sendFollowUpReminder({
    to,
    counsellorName,
    leadName,
    leadPhone,
    leadEmail,
    scheduledAt,
    method,
    leadUrl,
    reminderCount,
  }) {
    const subject = `Overdue follow-up reminder: ${leadName}`;
    const html = `
      <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6;">
        <h2 style="margin-bottom: 12px;">Overdue follow-up reminder</h2>
        <p>Hello ${counsellorName || 'Team'},</p>
        <p>A scheduled follow-up is now overdue and needs your attention.</p>
        <table style="border-collapse: collapse; margin: 16px 0;">
          <tr><td style="padding: 6px 12px 6px 0;"><strong>Lead</strong></td><td>${leadName}</td></tr>
          <tr><td style="padding: 6px 12px 6px 0;"><strong>Mobile</strong></td><td>${leadPhone || 'Not provided'}</td></tr>
          <tr><td style="padding: 6px 12px 6px 0;"><strong>Email</strong></td><td>${leadEmail || 'Not provided'}</td></tr>
          <tr><td style="padding: 6px 12px 6px 0;"><strong>Scheduled for</strong></td><td>${new Date(
    scheduledAt
  ).toLocaleString()}</td></tr>
          <tr><td style="padding: 6px 12px 6px 0;"><strong>Method</strong></td><td>${method || 'Call'}</td></tr>
          <tr><td style="padding: 6px 12px 6px 0;"><strong>Reminder count</strong></td><td>${
  reminderCount || 1
}</td></tr>
        </table>
        ${
  leadUrl
    ? `<p><a href="${leadUrl}" style="display:inline-block; background:#0f172a; color:#fff; text-decoration:none; padding:10px 16px; border-radius:10px;">Open lead in CRM</a></p>`
    : ''
}
        <p style="margin-top: 18px;">Please complete or reschedule the follow-up to keep the pipeline current.</p>
      </div>
    `;

    const text = `Overdue follow-up reminder for ${leadName}. Scheduled for ${new Date(
      scheduledAt
    ).toLocaleString()}. ${leadUrl ? `Open CRM: ${leadUrl}` : ''}`;

    return EmailService.send({ to, subject, html, text });
  }

  static async sendFollowUpSummary({
    to,
    recipientName,
    title,
    intro,
    items,
  }) {
    const rows = items
      .map(
        (item) => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${item.leadName}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${
  item.counsellorName || '-'
}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${new Date(
    item.scheduledAt
  ).toLocaleString()}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${item.status}</td>
          </tr>
        `
      )
      .join('');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6;">
        <h2>${title}</h2>
        <p>Hello ${recipientName || 'Team'},</p>
        <p>${intro}</p>
        <table style="border-collapse: collapse; width: 100%; margin-top: 16px;">
          <thead>
            <tr>
              <th style="text-align:left;padding:8px 10px;border-bottom:2px solid #cbd5e1;">Lead</th>
              <th style="text-align:left;padding:8px 10px;border-bottom:2px solid #cbd5e1;">Counsellor</th>
              <th style="text-align:left;padding:8px 10px;border-bottom:2px solid #cbd5e1;">Scheduled</th>
              <th style="text-align:left;padding:8px 10px;border-bottom:2px solid #cbd5e1;">Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    const text = `${title}\n\n${items
      .map(
        (item) =>
          `${item.leadName} | ${item.counsellorName || '-'} | ${new Date(item.scheduledAt).toLocaleString()} | ${item.status}`
      )
      .join('\n')}`;

    return EmailService.send({ to, subject: title, html, text });
  }
}

EmailService._transportBundle = null;
EmailService._verifiedTransportKey = '';

module.exports = EmailService;
