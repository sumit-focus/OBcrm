// Structured logger. Emits one JSON object per log line with consistent field
// names (level, ts, msg, requestId, userId, tenantId, error, ...). Uses pino
// when installed (production-grade) and falls back to a console wrapper so the
// codebase keeps working without the dependency.

const requestContext = require('./requestContext');
const sentry = require('./sentry');

let pinoInstance = null;
const tryLoadPino = () => {
  if (pinoInstance !== null) return;
  try {
    const pino = require('pino');
    pinoInstance = pino({
      level: process.env.LOG_LEVEL || 'info',
      base: {
        service: 'obcrms-backend',
        env: process.env.NODE_ENV || 'development',
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: {
        paths: [
          'password',
          'passwordHash',
          'token',
          'authorization',
          '*.password',
          '*.passwordHash',
          '*.token',
          'req.headers.authorization',
          'req.headers.cookie',
        ],
        remove: true,
      },
    });
  } catch (error) {
    pinoInstance = false;
  }
};

const enrich = (extra = {}) => ({
  requestId: requestContext.get('requestId') || 'no-trace',
  userId: requestContext.get('userId') || undefined,
  tenantId: requestContext.get('tenantId') || undefined,
  role: requestContext.get('role') || undefined,
  ...extra,
});

const writeFallback = (level, payload) => {
  const line = JSON.stringify({ level, ts: new Date().toISOString(), ...payload });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else if (level === 'debug') console.debug(line);
  else console.log(line);
};

const log = (level, payloadOrMessage, extra = {}) => {
  tryLoadPino();
  const payload =
    typeof payloadOrMessage === 'string'
      ? { msg: payloadOrMessage, ...extra }
      : { ...payloadOrMessage, ...extra };
  const enriched = enrich(payload);

  if (pinoInstance) {
    pinoInstance[level](enriched, enriched.msg);
    return;
  }
  writeFallback(level, enriched);
};

const error = (payload, extra) => {
  const enriched = typeof payload === 'string' ? { msg: payload, ...extra } : { ...payload, ...extra };
  log('error', enriched);
  if (enriched.error || enriched.err) {
    sentry.captureException(enriched.error || enriched.err, enriched);
  }
};

const warn = (payload, extra) => log('warn', payload, extra);
const info = (payload, extra) => log('info', payload, extra);
const debug = (payload, extra) => log('debug', payload, extra);

const child = (bindings = {}) => ({
  error: (payload, extra) => error(payload, { ...bindings, ...(extra || {}) }),
  warn: (payload, extra) => warn(payload, { ...bindings, ...(extra || {}) }),
  info: (payload, extra) => info(payload, { ...bindings, ...(extra || {}) }),
  debug: (payload, extra) => debug(payload, { ...bindings, ...(extra || {}) }),
});

module.exports = { error, warn, info, debug, child };
