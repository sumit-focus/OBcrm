// Sentry integration. Loads lazily so the application boots without @sentry/node
// installed; activates the moment SENTRY_DSN is set and the package is present.
//
// Configuration env vars:
//   SENTRY_DSN                       — Sentry project DSN (required to enable)
//   SENTRY_ENVIRONMENT               — overrides NODE_ENV for the environment tag
//   SENTRY_RELEASE                   — release identifier (commit SHA / version tag)
//   SENTRY_TRACES_SAMPLE_RATE        — float 0..1, default 0.1
//   SENTRY_PROFILES_SAMPLE_RATE      — float 0..1, default 0 (disabled)
//   SENTRY_PII                       — set to 'true' to send user emails / IPs
//
// Compatible with @sentry/node v8+. v7 callers should use the legacy Handlers
// API directly; the wrappers here use v8's expressIntegration / errorHandler.

let SentrySdk = null;
let profilingIntegration = null;

const tryLoad = () => {
  if (SentrySdk !== null) return;
  try {
    SentrySdk = require('@sentry/node');
  } catch (error) {
    SentrySdk = false;
    return;
  }
  try {
    const profiling = require('@sentry/profiling-node');
    profilingIntegration = profiling.nodeProfilingIntegration?.();
  } catch (error) {
    profilingIntegration = null;
  }
};

const dsnConfigured = () => Boolean(process.env.SENTRY_DSN && process.env.SENTRY_DSN.trim());
const isReady = () => Boolean(SentrySdk) && dsnConfigured();

const init = () => {
  tryLoad();
  if (!SentrySdk) {
    if (dsnConfigured()) {
      // eslint-disable-next-line no-console
      console.warn('[sentry] SENTRY_DSN is set but @sentry/node is not installed. Run: npm install @sentry/node @sentry/profiling-node');
    }
    return false;
  }
  if (!dsnConfigured()) {
    return false;
  }

  const integrations = [];
  if (profilingIntegration) integrations.push(profilingIntegration);

  SentrySdk.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: process.env.SENTRY_RELEASE || undefined,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0.1),
    profilesSampleRate: Number(process.env.SENTRY_PROFILES_SAMPLE_RATE || 0),
    sendDefaultPii: String(process.env.SENTRY_PII || '').toLowerCase() === 'true',
    integrations,
  });

  // eslint-disable-next-line no-console
  console.log('[sentry] initialized');
  return true;
};

const noopMiddleware = (req, res, next) => next();
const noopErrorMiddleware = (err, req, res, next) => next(err);

// In Sentry v8, requestHandler / errorHandler shape differs.
const requestHandler = () => {
  if (!isReady()) return noopMiddleware;
  if (typeof SentrySdk.expressMiddleware === 'function') {
    return SentrySdk.expressMiddleware();
  }
  if (SentrySdk.Handlers?.requestHandler) {
    return SentrySdk.Handlers.requestHandler();
  }
  return noopMiddleware;
};

const errorHandler = () => {
  if (!isReady()) return noopErrorMiddleware;
  if (typeof SentrySdk.expressErrorHandler === 'function') {
    return SentrySdk.expressErrorHandler();
  }
  if (SentrySdk.Handlers?.errorHandler) {
    return SentrySdk.Handlers.errorHandler();
  }
  return noopErrorMiddleware;
};

const setupExpress = (app) => {
  if (!isReady()) return;
  // v8: setupExpressErrorHandler(app) installs the error handler in place.
  if (typeof SentrySdk.setupExpressErrorHandler === 'function') {
    SentrySdk.setupExpressErrorHandler(app);
    return;
  }
  // v7 / legacy: manually mount the error handler middleware.
  if (SentrySdk.Handlers?.errorHandler) {
    app.use(SentrySdk.Handlers.errorHandler());
  }
};

const captureException = (error, context = {}) => {
  if (!isReady() || !error) return;
  SentrySdk.withScope((scope) => {
    if (context.requestId) scope.setTag('request_id', context.requestId);
    if (context.tenantId) scope.setTag('tenant_id', String(context.tenantId));
    if (context.companyId) scope.setTag('company_id', String(context.companyId));
    if (context.userId) scope.setUser({ id: String(context.userId), email: context.email });
    if (context.role) scope.setTag('role', String(context.role));
    if (context.module) scope.setTag('module', String(context.module));
    if (context.extras && typeof context.extras === 'object') {
      Object.entries(context.extras).forEach(([k, v]) => scope.setExtra(k, v));
    }
    SentrySdk.captureException(error);
  });
};

const captureMessage = (message, level = 'info', context = {}) => {
  if (!isReady() || !message) return;
  SentrySdk.withScope((scope) => {
    scope.setLevel(level);
    if (context.requestId) scope.setTag('request_id', context.requestId);
    if (context.tenantId) scope.setTag('tenant_id', String(context.tenantId));
    SentrySdk.captureMessage(message);
  });
};

const setUser = (user) => {
  if (!isReady()) return;
  if (!user) {
    SentrySdk.setUser(null);
    return;
  }
  SentrySdk.setUser({
    id: String(user._id || user.id || ''),
    email: user.email,
    role: user.role,
  });
};

const flush = async (timeoutMs = 2000) => {
  if (!isReady()) return true;
  try {
    return await SentrySdk.flush(timeoutMs);
  } catch (error) {
    return false;
  }
};

module.exports = {
  init,
  isReady,
  requestHandler,
  errorHandler,
  setupExpress,
  captureException,
  captureMessage,
  setUser,
  flush,
};
