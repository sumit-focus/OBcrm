const nodemailer = require('nodemailer');
const ejs = require('ejs');
const path = require('path');
const fs = require('fs');

const normalizeBoolean = (value) =>
  ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
const RETRYABLE_SMTP_RESPONSE_CODES = new Set([421, 450, 451, 452]);
const RETRYABLE_ERROR_CODES = new Set(['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS']);
const EMAIL_ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_SMTP_VERIFY_TIMEOUT_MS = 5000;
const DEFAULT_SMTP_CONNECTION_TIMEOUT_MS = 5000;
const DEFAULT_SMTP_GREETING_TIMEOUT_MS = 5000;
const DEFAULT_SMTP_SOCKET_TIMEOUT_MS = 10000;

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

  static _normalizeTimeout(value, fallback, minimum = 1000, maximum = 60000) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    return Math.min(Math.max(parsed, minimum), maximum);
  }

  static _getVerifyTimeoutMs() {
    return EmailService._normalizeTimeout(
      process.env.SMTP_VERIFY_TIMEOUT_MS,
      DEFAULT_SMTP_VERIFY_TIMEOUT_MS
    );
  }

  static _getTransportTimeouts() {
    return {
      connectionTimeout: EmailService._normalizeTimeout(
        process.env.SMTP_CONNECTION_TIMEOUT_MS,
        DEFAULT_SMTP_CONNECTION_TIMEOUT_MS
      ),
      greetingTimeout: EmailService._normalizeTimeout(
        process.env.SMTP_GREETING_TIMEOUT_MS,
        DEFAULT_SMTP_GREETING_TIMEOUT_MS
      ),
      socketTimeout: EmailService._normalizeTimeout(
        process.env.SMTP_SOCKET_TIMEOUT_MS,
        DEFAULT_SMTP_SOCKET_TIMEOUT_MS
      ),
    };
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
    const explicitMessage = String(error.message || error.errorMessageSafe || '').trim();

    if (['EMAIL_CONFIG_INVALID', 'EMAIL_NOT_READY'].includes(errorCode) && explicitMessage) {
      return explicitMessage;
    }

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

    if (explicitMessage) {
      return explicitMessage;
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

  static _createError({
    code = 'EMAIL_NOT_READY',
    command = '',
    message = 'Email delivery is unavailable.',
    transportMode = '',
    responseCode = null,
    cause = null,
  } = {}) {
    const error = new Error(message);
    error.code = code;
    error.command = command;
    error.transportMode = transportMode;
    error.errorMessageSafe = message;

    if (responseCode) {
      error.responseCode = responseCode;
    }

    if (cause) {
      error.cause = cause;
    }

    return error;
  }

  static _buildConfigurationMessage({ mode, missingFields }) {
    if (mode !== 'smtp') {
      return `Email delivery is configured for ${mode} mode.`;
    }

    if (missingFields.length > 0) {
      return `Missing required email configuration: ${missingFields.join(', ')}`;
    }

    return 'Email delivery is configured for smtp mode.';
  }

  static _buildReadinessState(status, overrides = {}) {
    const smtpVerificationPassed = Boolean(overrides.smtpVerificationPassed);
    const checkedAt =
      overrides.checkedAt instanceof Date
        ? overrides.checkedAt
        : overrides.checkedAt
          ? new Date(overrides.checkedAt)
          : null;
    const lastError = overrides.lastError || null;
    const productionReady = status.mode === 'smtp' ? status.ready && smtpVerificationPassed : false;

    return {
      mode: status.mode,
      smtpConfigured: status.smtpConfigured,
      smtpVerificationPassed,
      fromAddressConfigured: status.fromAddressConfigured,
      fromAddressValid: status.fromAddressValid,
      productionReady,
      available: status.mode === 'smtp' ? productionReady : status.ready,
      lastError,
      checkedAt,
      deliveryModeExplicit: status.deliveryModeExplicit,
      secureProtocol: status.secureProtocol,
    };
  }

  static _setReadinessState(status, overrides = {}) {
    const readinessKey = EmailService._getTransportKey({
      mode: status.mode,
      config: status.config,
    });
    const previous =
      EmailService._readiness && EmailService._readinessKey === readinessKey
        ? EmailService._readiness
        : null;

    const nextState = EmailService._buildReadinessState(status, {
      smtpVerificationPassed:
        typeof overrides.smtpVerificationPassed === 'boolean'
          ? overrides.smtpVerificationPassed
          : Boolean(
              previous?.smtpVerificationPassed &&
                EmailService._verifiedTransportKey === readinessKey
            ),
      lastError:
        Object.prototype.hasOwnProperty.call(overrides, 'lastError')
          ? overrides.lastError
          : previous?.lastError || null,
      checkedAt:
        Object.prototype.hasOwnProperty.call(overrides, 'checkedAt')
          ? overrides.checkedAt
          : previous?.checkedAt || null,
    });

    EmailService._readiness = nextState;
    EmailService._readinessKey = readinessKey;

    if (!nextState.smtpVerificationPassed && EmailService._verifiedTransportKey === readinessKey) {
      EmailService._verifiedTransportKey = '';
    }

    return { ...nextState };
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
      if (!config.host) missingFields.push('SMTP_HOST');
      if (!config.port) missingFields.push('SMTP_PORT');
      if (!config.user) missingFields.push('SMTP_USER');
      if (!config.pass) missingFields.push('SMTP_PASS');
      if (!config.from) missingFields.push('EMAIL_FROM');
      else if (!fromAddressValid) missingFields.push('EMAIL_FROM_FORMAT');
    }

    const ready = missingFields.length === 0;

    return {
      mode,
      config,
      missingFields,
      ready,
      configValid: ready,
      supportsLiveDelivery: mode === 'smtp' && ready,
      smtpConfigured,
      fromAddressConfigured,
      fromAddressValid,
      productionReady: false,
      deliveryModeExplicit: Boolean(String(process.env.EMAIL_DELIVERY_MODE || '').trim()),
      secureProtocol: config.secure ? 'implicit_tls' : 'starttls_or_plain',
      message: EmailService._buildConfigurationMessage({ mode, missingFields }),
    };
  }

  static getReadiness() {
    return EmailService._setReadinessState(EmailService.getConfigurationStatus());
  }

  static assertConfiguration() {
    const status = EmailService.getConfigurationStatus();
    if (!status.ready) {
      throw EmailService._createError({
        code: 'EMAIL_CONFIG_INVALID',
        command: 'CONFIG',
        message: status.message,
        transportMode: status.mode,
      });
    }

    return status;
  }

  static isConfigured() {
    return EmailService.getReadiness().available;
  }

  static resetCache() {
    EmailService._transportBundle = null;
    EmailService._verifiedTransportKey = '';
    EmailService._readiness = null;
    EmailService._readinessKey = '';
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
    const transportTimeouts = EmailService._getTransportTimeouts();

    return {
      transporter: nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.user,
          pass: config.pass,
        },
        ...transportTimeouts,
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

  static async _withTimeout(promise, timeoutMs, { command = '', transportMode = '' } = {}) {
    let timeoutHandle = null;

    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(
              EmailService._createError({
                code: 'ETIMEDOUT',
                command,
                message:
                  'SMTP connection timed out. Check SMTP host, port, and network reachability.',
                transportMode,
              })
            );
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  static async _sendWithRetries(transporter, mailOptions, mode) {
    const maxAttempts = mode === 'smtp' ? 2 : 1;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await transporter.sendMail(mailOptions);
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

  static _logReadinessSummary(context, readiness) {
    console.info(`[email] ${context}`, {
      mode: readiness.mode,
      smtpConfigured: readiness.smtpConfigured,
      smtpVerificationPassed: readiness.smtpVerificationPassed,
      fromAddressConfigured: readiness.fromAddressConfigured,
      fromAddressValid: readiness.fromAddressValid,
      productionReady: readiness.productionReady,
      checkedAt: readiness.checkedAt ? readiness.checkedAt.toISOString() : null,
    });
  }

  static async verifyConnection({
    force = false,
    timeoutMs = EmailService._getVerifyTimeoutMs(),
    reason = 'verify',
  } = {}) {
    const status = EmailService.getConfigurationStatus();

    if (status.mode !== 'smtp') {
      return {
        ok: true,
        skipped: true,
        mode: status.mode,
        readiness: EmailService._setReadinessState(status, {
          smtpVerificationPassed: false,
          lastError: null,
          checkedAt: new Date(),
        }),
      };
    }

    if (!status.ready) {
      const error = EmailService._createError({
        code: 'EMAIL_CONFIG_INVALID',
        command: 'CONFIG',
        message: status.message,
        transportMode: status.mode,
      });
      const sanitizedError = EmailService._sanitizeError(error);
      EmailService._setReadinessState(status, {
        smtpVerificationPassed: false,
        lastError: sanitizedError,
        checkedAt: new Date(),
      });
      throw error;
    }

    const { transporter, config, mode, key } = EmailService._getTransporter();

    if (!force && EmailService._verifiedTransportKey === key) {
      return {
        ok: true,
        mode,
        cached: true,
        readiness: EmailService._setReadinessState(status, {
          smtpVerificationPassed: true,
          lastError: null,
          checkedAt: new Date(),
        }),
      };
    }

    try {
      await EmailService._withTimeout(transporter.verify(), timeoutMs, {
        command: 'CONN',
        transportMode: mode,
      });
      EmailService._verifiedTransportKey = key;

      const readiness = EmailService._setReadinessState(status, {
        smtpVerificationPassed: true,
        lastError: null,
        checkedAt: new Date(),
      });

      console.info('[email] SMTP connection verified', {
        reason,
        mode,
        host: config.host,
        port: config.port,
        from: EmailService._maskEmailAddress(config.from),
        timeoutMs,
      });

      return {
        ok: true,
        mode,
        readiness,
      };
    } catch (error) {
      const sanitizedError = EmailService._sanitizeError({
        ...error,
        command: error.command || 'CONN',
        transportMode: mode,
      });

      EmailService._verifiedTransportKey = '';
      EmailService._setReadinessState(status, {
        smtpVerificationPassed: false,
        lastError: sanitizedError,
        checkedAt: new Date(),
      });
      transporter.close?.();

      throw EmailService._createError({
        code: sanitizedError.code || 'EMAIL_NOT_READY',
        command: sanitizedError.command || 'CONN',
        message: sanitizedError.message,
        transportMode: mode,
        responseCode: sanitizedError.responseCode || null,
        cause: error,
      });
    }
  }

  static async refreshReadiness({
    failOnError = false,
    verifySmtp = true,
    timeoutMs = EmailService._getVerifyTimeoutMs(),
    reason = 'startup',
  } = {}) {
    const status = EmailService.getConfigurationStatus();

    if (status.mode !== 'smtp') {
      const readiness = EmailService._setReadinessState(status, {
        smtpVerificationPassed: false,
        lastError: null,
        checkedAt: new Date(),
      });

      EmailService._logReadinessSummary('Startup readiness', readiness);
      console.warn('[email] Live SMTP delivery is disabled for this process', {
        emailMode: status.mode,
        productionReady: false,
      });

      return readiness;
    }

    if (!status.ready) {
      const error = EmailService._createError({
        code: 'EMAIL_CONFIG_INVALID',
        command: 'CONFIG',
        message: status.message,
        transportMode: status.mode,
      });
      const sanitizedError = EmailService._sanitizeError(error);
      const readiness = EmailService._setReadinessState(status, {
        smtpVerificationPassed: false,
        lastError: sanitizedError,
        checkedAt: new Date(),
      });

      console.error('[email] Email readiness degraded', {
        stage: reason,
        ...sanitizedError,
        smtpConfigured: readiness.smtpConfigured,
        fromAddressConfigured: readiness.fromAddressConfigured,
        fromAddressValid: readiness.fromAddressValid,
      });

      if (failOnError) {
        throw error;
      }

      return readiness;
    }

    if (!verifySmtp) {
      const readiness = EmailService._setReadinessState(status, {
        smtpVerificationPassed: false,
        lastError: null,
        checkedAt: new Date(),
      });
      EmailService._logReadinessSummary('Startup readiness', readiness);
      return readiness;
    }

    try {
      const result = await EmailService.verifyConnection({
        force: true,
        timeoutMs,
        reason,
      });
      EmailService._logReadinessSummary('Startup readiness', result.readiness);
      return result.readiness;
    } catch (error) {
      const readiness = EmailService.getReadiness();

      console.error('[email] Email readiness degraded', {
        stage: reason,
        ...(readiness.lastError || EmailService._sanitizeError(error)),
        smtpConfigured: readiness.smtpConfigured,
        fromAddressConfigured: readiness.fromAddressConfigured,
        fromAddressValid: readiness.fromAddressValid,
      });

      if (failOnError) {
        throw error;
      }

      return readiness;
    }
  }

  static async reportStartupStatus(options = {}) {
    return EmailService.refreshReadiness(options);
  }

  static async _ensureMailDeliveryAvailable({ operation = 'send' } = {}) {
    const status = EmailService.getConfigurationStatus();

    if (status.mode !== 'smtp') {
      return {
        status,
        readiness: EmailService._setReadinessState(status, {
          smtpVerificationPassed: false,
          lastError: null,
          checkedAt: new Date(),
        }),
      };
    }

    if (!status.ready) {
      const error = EmailService._createError({
        code: 'EMAIL_CONFIG_INVALID',
        command: 'CONFIG',
        message: status.message,
        transportMode: status.mode,
      });
      const sanitizedError = EmailService._sanitizeError(error);
      EmailService._setReadinessState(status, {
        smtpVerificationPassed: false,
        lastError: sanitizedError,
        checkedAt: new Date(),
      });

      console.error('[email] Live SMTP delivery unavailable', {
        operation,
        ...sanitizedError,
        smtpConfigured: status.smtpConfigured,
        fromAddressConfigured: status.fromAddressConfigured,
        fromAddressValid: status.fromAddressValid,
      });

      throw error;
    }

    const readiness = EmailService.getReadiness();
    if (readiness.smtpVerificationPassed) {
      return {
        status,
        readiness,
      };
    }

    try {
      await EmailService.verifyConnection({
        force: true,
        timeoutMs: EmailService._getVerifyTimeoutMs(),
        reason: operation,
      });

      return {
        status,
        readiness: EmailService.getReadiness(),
      };
    } catch (error) {
      const degradedReadiness = EmailService.getReadiness();

      console.error('[email] Live SMTP delivery unavailable', {
        operation,
        ...(degradedReadiness.lastError || EmailService._sanitizeError(error)),
        smtpConfigured: degradedReadiness.smtpConfigured,
        fromAddressConfigured: degradedReadiness.fromAddressConfigured,
        fromAddressValid: degradedReadiness.fromAddressValid,
      });

      throw EmailService._createError({
        code: degradedReadiness.lastError?.code || 'EMAIL_NOT_READY',
        command: degradedReadiness.lastError?.command || 'READY',
        message: degradedReadiness.lastError?.message || 'Email delivery is unavailable.',
        transportMode: degradedReadiness.mode,
        responseCode: degradedReadiness.lastError?.responseCode || null,
      });
    }
  }

  static async _dispatchMail({
    to,
    mailOptions,
    operation = 'send',
    successLogLabel = '[email] Message dispatched',
    failureLogLabel = '[email] Message delivery failed',
  }) {
    let mode = '';

    try {
      await EmailService._ensureMailDeliveryAvailable({ operation });
      const { transporter, config, mode: transportMode } = EmailService._getTransporter();
      mode = transportMode;

      const info = await EmailService._sendWithRetries(
        transporter,
        {
          from: config.from,
          ...mailOptions,
        },
        mode
      );

      const delivery = EmailService._sanitizeDeliveryInfo({
        ...info,
        attemptedAt: new Date(),
        transportMode: mode,
        status: 'sent',
      });

      if (mode === 'smtp') {
        EmailService._setReadinessState(EmailService.getConfigurationStatus(), {
          smtpVerificationPassed: true,
          lastError: null,
          checkedAt: new Date(),
        });
      }

      console.info(successLogLabel, {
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

      if ((error.transportMode || mode || EmailService.getConfigurationStatus().mode) === 'smtp') {
        EmailService._setReadinessState(EmailService.getConfigurationStatus(), {
          smtpVerificationPassed: false,
          lastError: normalizedError,
          checkedAt: new Date(),
        });
      }

      console.error(failureLogLabel, {
        ...normalizedError,
        to: EmailService._maskEmailAddress(to),
      });

      const wrappedError = new Error(`Email delivery failed: ${normalizedError.message}`);
      wrappedError.code = normalizedError.code || 'EMAIL_NOT_READY';
      wrappedError.responseCode = normalizedError.responseCode;
      wrappedError.command = normalizedError.command;
      wrappedError.transportMode = normalizedError.transportMode || mode;
      wrappedError.attempt = normalizedError.attempt;
      wrappedError.errorMessageSafe = normalizedError.message;
      throw wrappedError;
    }
  }

  static async send({ to, subject, html, text }) {
    return EmailService._dispatchMail({
      to,
      operation: 'send',
      successLogLabel: '[email] Message dispatched',
      failureLogLabel: '[email] Message delivery failed',
      mailOptions: {
        to,
        subject,
        html,
        text,
      },
    });
  }

  // Provider-pluggable entry point. Routes through src/email/providers.js which
  // selects SMTP / SendGrid / Postmark based on EMAIL_PROVIDER env (or auto-
  // detects based on present API keys). The queue's `email.send` job calls this.
  static async dispatch(payload = {}) {
    // eslint-disable-next-line global-require
    const providers = require('../src/email/providers');
    const config = EmailService._getConfig();
    return providers.dispatch({
      from: payload.from || config.from,
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      replyTo: payload.replyTo,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      headers: payload.headers,
      attachments: payload.attachments,
      tags: payload.tags,
      metadata: payload.metadata,
      operation: payload.operation || 'dispatch',
    });
  }

  // High-level helper: enqueue when the queue is configured, send synchronously
  // otherwise. Use this from request handlers to keep the request thread fast.
  static async enqueueOrSend(payload = {}) {
    // eslint-disable-next-line global-require
    const queue = require('../src/queue');
    if (queue.isEnabled()) {
      return queue.enqueue(queue.QUEUE_NAMES.EMAIL, 'email.send', payload);
    }
    return EmailService.dispatch(payload);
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

    const fromAddress = EmailService._extractEmailAddress(EmailService._getConfig().from);

    return EmailService._dispatchMail({
      to,
      operation: 'sendInvoice',
      successLogLabel: '[email] Invoice message dispatched',
      failureLogLabel: '[email] Invoice delivery failed',
      mailOptions: {
        from: fromAddress
          ? `"${invoiceData.companyName}" <${fromAddress}>`
          : EmailService._getConfig().from,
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
    });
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
EmailService._readiness = null;
EmailService._readinessKey = '';

module.exports = EmailService;
