const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const { buildOriginList, isOriginAllowed } = require('../../utils/origins');
const { logSecurityEvent } = require('../../utils/securityLog');
const {
  enforceTrustedOriginForCookieAuth,
} = require('../../middleware/trustedOriginGuard');
const EmailService = require('../../utils/EmailService');
const { registerRoutes } = require('./registerRoutes');
const { getRuntimeMetadata } = require('../config/runtimeMetadata');
const { getMongoRuntimeState } = require('../config/mongoRuntime');
const requestContext = require('../observability/requestContext');
const sentry = require('../observability/sentry');
const queue = require('../queue');

const buildHealthPayload = ({ nodeEnv, isMongoConnected, isMongoConfigured }) => {
  const runtime = getRuntimeMetadata();
  const mongoRuntime = getMongoRuntimeState();
  const overallStatus = !isMongoConfigured
    ? 'warning'
    : isMongoConnected
      ? 'healthy'
      : 'degraded';

  const emailReadiness = EmailService.getReadiness();
  const emailCheckStatus =
    emailReadiness.mode === 'smtp'
      ? emailReadiness.productionReady
        ? 'healthy'
        : 'degraded'
      : 'warning';

  return {
    status: overallStatus,
    service: runtime.service,
    version: runtime.version,
    commitSha: runtime.commitSha,
    environment: runtime.environment || nodeEnv,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    checks: {
      app: 'healthy',
      database: !isMongoConfigured ? 'warning' : isMongoConnected ? 'healthy' : 'degraded',
      email: emailCheckStatus,
    },
    mongo: !isMongoConfigured ? 'not_configured' : isMongoConnected ? 'connected' : 'disconnected',
    mongoDetails: {
      targetHost: mongoRuntime.targetHost,
      readyState: mongoRuntime.readyState,
      readyStateLabel: mongoRuntime.readyStateLabel,
      dnsServers: mongoRuntime.dnsServers,
      dnsOverrideApplied: mongoRuntime.dnsOverrideApplied,
      lastError: mongoRuntime.lastError,
      lastConnectAttemptAt: mongoRuntime.lastConnectAttemptAt,
      lastConnectedAt: mongoRuntime.lastConnectedAt,
      lastDisconnectedAt: mongoRuntime.lastDisconnectedAt,
      connectAttempts: mongoRuntime.connectAttempts,
    },
    email: {
      mode: emailReadiness.mode,
      smtpConfigured: emailReadiness.smtpConfigured,
      smtpVerificationPassed: emailReadiness.smtpVerificationPassed,
      fromAddressConfigured: emailReadiness.fromAddressConfigured,
      fromAddressValid: emailReadiness.fromAddressValid,
      productionReady: emailReadiness.productionReady,
      checkedAt: emailReadiness.checkedAt ? emailReadiness.checkedAt.toISOString() : null,
      lastError: emailReadiness.lastError || null,
    },
    renderServiceId: runtime.renderServiceId,
    renderServiceName: runtime.renderServiceName,
  };
};

function createApp({ nodeEnv = process.env.NODE_ENV || 'development' } = {}) {
  const app = express();
  const isProduction = nodeEnv === 'production';
  const allowedOrigins = buildOriginList({ nodeEnv });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Request context first — every downstream log/Sentry breadcrumb references requestId.
  app.use(requestContext.middleware());

  // Sentry's request handler must come BEFORE any other middleware so it captures all
  // routes. The wrapper no-ops when SENTRY_DSN is not set.
  app.use(sentry.requestHandler());

  // Security Middlewares
  app.use(helmet());
  app.use(mongoSanitize());
  app.use(compression());

  // Global rate limiting — IP based, with skip for health probes. Per-tenant
  // limits live alongside this and are applied by routers that need them.
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests from this IP. Please try again later.',
    },
    skip: (req) => {
      return req.path === '/health' || req.path === '/' || req.path === '/api/health' || req.path === '/ready';
    },
  });

  if (isProduction) {
    app.use('/api', limiter);
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        if (isOriginAllowed(origin, allowedOrigins)) {
          return callback(null, true);
        }

        logSecurityEvent('cors_origin_blocked', {
          origin,
          path: 'cors_preflight',
        });

        const corsError = new Error(`CORS: Origin ${origin} not allowed`);
        corsError.status = 403;
        return callback(corsError, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Tenant-Id'],
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(require('cookie-parser')());
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(morgan(isProduction ? 'combined' : 'dev'));
  app.use('/api', enforceTrustedOriginForCookieAuth({ allowedOrigins }));

  app.get('/', (req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'Trust Education CRM API Running',
      environment: nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health', (req, res) => {
    const mongoose = require('mongoose');
    const isMongoConnected = mongoose.connection.readyState === 1;
    const isMongoConfigured = Boolean(process.env.MONGO_URI);
    const payload = buildHealthPayload({
      nodeEnv,
      isMongoConnected,
      isMongoConfigured,
    });

    res.status(payload.status === 'degraded' ? 503 : 200).json(payload);
  });

  // Mirror health check under /api/health for platform probes that expect it
  app.get('/api/health', (req, res) => {
    const mongoose = require('mongoose');
    const isMongoConnected = mongoose.connection.readyState === 1;
    const isMongoConfigured = Boolean(process.env.MONGO_URI);
    const payload = buildHealthPayload({
      nodeEnv,
      isMongoConnected,
      isMongoConfigured,
    });

    res.status(payload.status === 'degraded' ? 503 : 200).json(payload);
  });

  // Readiness probe — distinct from /health: returns 200 only when the process can serve
  // traffic right now (Mongo connected + email layer not error). Use this for Kubernetes
  // readinessProbe / load-balancer healthcheck.
  app.get('/ready', (req, res) => {
    const mongoose = require('mongoose');
    const mongoReady = mongoose.connection.readyState === 1;
    const emailReady = EmailService.getReadiness?.()?.mode !== 'error';
    const queueReady = !queue.isEnabled() || queue.isHealthy?.() !== false;
    const ok = mongoReady && emailReady && queueReady;
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ready' : 'not_ready',
      checks: {
        mongo: mongoReady ? 'ready' : 'not_ready',
        email: emailReady ? 'ready' : 'degraded',
        queue: queue.isEnabled() ? (queueReady ? 'ready' : 'degraded') : 'not_configured',
      },
      timestamp: new Date().toISOString(),
    });
  });

  if (!isProduction) {
    app.get('/test', (req, res) => {
      res.json({ message: 'Test endpoint working', timestamp: new Date().toISOString() });
    });
  }

  const { setupSwagger } = require('../config/swagger');
  setupSwagger(app);

  registerRoutes(app);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Sentry's express error handler. In v8 setupExpressErrorHandler(app) installs
  // the handler internally; in v7 we fall back to a manual middleware. Calling
  // both registers two handlers — pick one.
  sentry.setupExpress(app);

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const statusCode = err.statusCode || err.status || 500;
    // Don't double-log if Sentry already captured; log structured form for runbook visibility.
    try {
      const log = require('../observability/structuredLogger');
      log.error({ msg: 'unhandled_request_error', statusCode, error: { name: err.name, message: err.message, stack: err.stack } });
    } catch {
      console.error('SERVER ERROR:', err);
    }
    res.status(statusCode).json({
      success: false,
      message: err.message || 'Internal Server Error',
      error: isProduction ? undefined : err.stack,
    });
  });

  return {
    app,
    allowedOrigins,
  };
}

module.exports = {
  createApp,
};
