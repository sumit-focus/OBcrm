const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const Joi = require('joi');

const normalizeBoolean = (value, fallback = false) => {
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

const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\//i;
const NODE_ENV_VALUES = ['development', 'test', 'production'];
const EMAIL_DELIVERY_MODES = ['smtp', 'json', 'stream'];
const EMAIL_ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const extractEmailAddress = (value = '') => {
  const normalized = String(value || '').trim();
  if (!normalized) {
    return '';
  }

  const angleMatch = normalized.match(/<([^>]+)>/);
  return String(angleMatch ? angleMatch[1] : normalized).trim();
};

const buildEnvSchema = () =>
  Joi.object({
    NODE_ENV: Joi.string()
      .trim()
      .valid(...NODE_ENV_VALUES)
      .default('development'),
    PORT: Joi.number().integer().min(1).max(65535).default(5000),
    MONGO_URI: Joi.string().trim().allow('').default(''),
    MONGO_DNS_SERVERS: Joi.string().trim().allow('').default(''),
    MONGO_CONNECT_STARTUP_MAX_ATTEMPTS: Joi.number().integer().min(1).max(100).default(6),
    MONGO_CONNECT_RETRY_DELAY_MS: Joi.number().integer().min(1000).max(60000).default(5000),
    MONGO_SERVER_SELECTION_TIMEOUT_MS: Joi.number()
      .integer()
      .min(1000)
      .max(120000)
      .default(10000),
    MONGO_SOCKET_TIMEOUT_MS: Joi.number().integer().min(1000).max(300000).default(45000),
    MONGO_CONNECT_TIMEOUT_MS: Joi.number().integer().min(1000).max(120000).default(10000),
    JWT_SECRET: Joi.string().trim().min(16).required(),
    FRONTEND_URL: Joi.string().trim().allow('').uri({ scheme: ['http', 'https'] }).default(''),
    FRONTEND_URLS: Joi.string().trim().allow('').default(''),
    SOCKET_ORIGIN: Joi.string().trim().allow('').uri({ scheme: ['http', 'https'] }).default(''),
    AUTH_COOKIE_NAME: Joi.string().trim().default('token'),
    ALLOW_MONGOLESS_STARTUP: Joi.boolean().truthy('true').falsy('false').default(false),
    EMAIL_DELIVERY_MODE: Joi.string()
      .trim()
      .lowercase()
      .valid(...EMAIL_DELIVERY_MODES)
      .default(''),
    SMTP_HOST: Joi.string().trim().allow('').default(''),
    SMTP_PORT: Joi.number().integer().min(1).max(65535).default(587),
    SMTP_SECURE: Joi.boolean().truthy('true').falsy('false').default(false),
    SMTP_USER: Joi.string().trim().allow('').default(''),
    SMTP_PASS: Joi.string().allow('').default(''),
    EMAIL_FROM: Joi.string().trim().allow('').default(''),
    PLATFORM_NAME: Joi.string().trim().min(2).max(120).default('Trust Education CRM'),
    TENANT_ADMIN_INVITE_TTL_HOURS: Joi.number().integer().min(1).max(24 * 30).default(72),
    TENANT_ADMIN_INVITE_RESEND_COOLDOWN_MINUTES: Joi.number()
      .integer()
      .min(0)
      .max(24 * 60)
      .default(10),
    TENANT_ADMIN_INVITE_MAX_SENDS_PER_24H: Joi.number().integer().min(1).max(100).default(5),
    EMAIL_HOST: Joi.string().trim().allow('').default(''),
    EMAIL_PORT: Joi.number().integer().min(1).max(65535).default(0),
    EMAIL_USER: Joi.string().trim().allow('').default(''),
    EMAIL_PASS: Joi.string().allow('').default(''),
  })
    .custom((value, helpers) => {
      const hasMongoUri = Boolean(String(value.MONGO_URI || '').trim());
      const allowMongolessStartup = Boolean(value.ALLOW_MONGOLESS_STARTUP);
      const frontendOrigins = [
        value.FRONTEND_URL,
        ...String(value.FRONTEND_URLS || '')
          .split(',')
          .map((entry) => entry.trim())
          .filter(Boolean),
      ];

      if (hasMongoUri && !MONGO_URI_PATTERN.test(value.MONGO_URI)) {
        return helpers.error('any.invalid', {
          message: 'MONGO_URI must start with mongodb:// or mongodb+srv://',
        });
      }

      if (!hasMongoUri && !allowMongolessStartup) {
        return helpers.error('any.invalid', {
          message: 'MONGO_URI is required unless ALLOW_MONGOLESS_STARTUP=true',
        });
      }

      if (value.NODE_ENV === 'production' && frontendOrigins.length === 0) {
        return helpers.error('any.invalid', {
          message: 'FRONTEND_URL or FRONTEND_URLS is required in production',
        });
      }

      const effectiveEmailMode =
        value.EMAIL_DELIVERY_MODE ||
        (value.NODE_ENV === 'production' ? 'smtp' : 'json');
      const effectiveSmtpHost = String(value.SMTP_HOST || value.EMAIL_HOST || '').trim();
      const effectiveSmtpPort =
        Number(value.SMTP_PORT) > 0 ? Number(value.SMTP_PORT) : Number(value.EMAIL_PORT) || 587;
      const effectiveSmtpUser = String(value.SMTP_USER || value.EMAIL_USER || '').trim();
      const effectiveSmtpPass = String(value.SMTP_PASS || value.EMAIL_PASS || '');
      const effectiveEmailFrom = String(value.EMAIL_FROM || effectiveSmtpUser).trim();
      const emailWarnings = [];

      if (value.NODE_ENV === 'production' && effectiveEmailMode !== 'smtp') {
        emailWarnings.push(
          `EMAIL_DELIVERY_MODE is ${effectiveEmailMode}; live SMTP delivery is disabled for this process.`
        );
      }

      if (effectiveEmailMode === 'smtp') {
        const missingEmailFields = [
          ['SMTP_HOST', effectiveSmtpHost],
          ['SMTP_PORT', effectiveSmtpPort],
          ['SMTP_USER', effectiveSmtpUser],
          ['SMTP_PASS', effectiveSmtpPass],
          ['EMAIL_FROM', effectiveEmailFrom],
          ['PLATFORM_NAME', value.PLATFORM_NAME],
          ['TENANT_ADMIN_INVITE_TTL_HOURS', value.TENANT_ADMIN_INVITE_TTL_HOURS],
        ]
          .filter(([, fieldValue]) => {
            if (typeof fieldValue === 'number') {
              return !Number.isFinite(fieldValue) || fieldValue <= 0;
            }

            return !String(fieldValue || '').trim();
          })
          .map(([fieldName]) => fieldName);

        if (missingEmailFields.length) {
          emailWarnings.push(
            `SMTP delivery is not launch-ready. Missing required email configuration: ${missingEmailFields.join(', ')}`
          );
        }

        if (
          effectiveEmailFrom &&
          !EMAIL_ADDRESS_PATTERN.test(extractEmailAddress(effectiveEmailFrom))
        ) {
          emailWarnings.push(
            'SMTP delivery is not launch-ready. EMAIL_FROM must contain a valid sender email address when SMTP delivery is enabled.'
          );
        }
      }

      return {
        ...value,
        FRONTEND_ORIGINS: frontendOrigins,
        EMAIL_DELIVERY_MODE: effectiveEmailMode,
        SMTP_HOST: effectiveSmtpHost,
        SMTP_PORT: effectiveSmtpPort,
        SMTP_USER: effectiveSmtpUser,
        SMTP_PASS: effectiveSmtpPass,
        EMAIL_FROM: effectiveEmailFrom,
        EMAIL_STARTUP_WARNINGS: emailWarnings,
      };
    })
    .messages({
      'any.invalid': '{{#message}}',
    });

function loadEnv() {
  const envCandidates = [
    path.resolve(__dirname, '..', '..', '.env'),
    path.resolve(__dirname, '..', '..', '..', '.env'),
  ];

  let loadedEnvFile = null;

  for (const envPath of envCandidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
      loadedEnvFile = envPath;
      break;
    }
  }

  process.env.ALLOW_MONGOLESS_STARTUP = String(
    normalizeBoolean(process.env.ALLOW_MONGOLESS_STARTUP, false)
  );

  const { error, value } = buildEnvSchema().validate(process.env, {
    abortEarly: false,
    allowUnknown: true,
    convert: true,
  });

  if (error) {
    const messages = error.details.map((detail) => detail.message).join('; ');
    console.error(`FATAL: Environment validation failed: ${messages}`);
    if (loadedEnvFile) {
      console.error(`Loaded environment file: ${loadedEnvFile}`);
    } else {
      console.error('No .env file found in Backend/ or project root.');
    }
    console.error('For Render, set these values in the service dashboard under Environment.');
    process.exit(1);
  }

  if (Array.isArray(value.EMAIL_STARTUP_WARNINGS) && value.EMAIL_STARTUP_WARNINGS.length) {
    console.error('[env] Non-fatal email configuration issue(s)', {
      mode: value.EMAIL_DELIVERY_MODE,
      warnings: value.EMAIL_STARTUP_WARNINGS,
    });
  }

  return {
    loadedEnvFile,
    NODE_ENV: value.NODE_ENV,
    PORT: value.PORT,
    MONGO_URI: value.MONGO_URI,
    MONGO_DNS_SERVERS: value.MONGO_DNS_SERVERS,
    MONGO_CONNECT_STARTUP_MAX_ATTEMPTS: value.MONGO_CONNECT_STARTUP_MAX_ATTEMPTS,
    MONGO_CONNECT_RETRY_DELAY_MS: value.MONGO_CONNECT_RETRY_DELAY_MS,
    MONGO_SERVER_SELECTION_TIMEOUT_MS: value.MONGO_SERVER_SELECTION_TIMEOUT_MS,
    MONGO_SOCKET_TIMEOUT_MS: value.MONGO_SOCKET_TIMEOUT_MS,
    MONGO_CONNECT_TIMEOUT_MS: value.MONGO_CONNECT_TIMEOUT_MS,
    JWT_SECRET: value.JWT_SECRET,
    FRONTEND_URL: value.FRONTEND_URL,
    FRONTEND_URLS: value.FRONTEND_URLS,
    FRONTEND_ORIGINS: value.FRONTEND_ORIGINS,
    ALLOW_MONGOLESS_STARTUP: value.ALLOW_MONGOLESS_STARTUP,
    EMAIL_DELIVERY_MODE: value.EMAIL_DELIVERY_MODE,
    SMTP_HOST: value.SMTP_HOST,
    SMTP_PORT: value.SMTP_PORT,
    SMTP_SECURE: value.SMTP_SECURE,
    SMTP_USER: value.SMTP_USER,
    EMAIL_FROM: value.EMAIL_FROM,
    PLATFORM_NAME: value.PLATFORM_NAME,
    TENANT_ADMIN_INVITE_TTL_HOURS: value.TENANT_ADMIN_INVITE_TTL_HOURS,
    EMAIL_STARTUP_WARNINGS: value.EMAIL_STARTUP_WARNINGS,
  };
}

module.exports = {
  loadEnv,
};
