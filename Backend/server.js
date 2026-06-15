// Load .env early so SENTRY_DSN, REDIS_URL, AWS_*, etc. are visible to the
// observability / queue / storage modules during their lazy init. The full
// loadEnv() Joi validation still runs further down — calling dotenv twice is
// idempotent.
require('dotenv').config();

// Sentry must be initialised before anything else so it can wrap unhandled exceptions
// from our own modules. The init call no-ops cleanly when SENTRY_DSN is unset or
// @sentry/node is not installed.
require('./src/observability/sentry').init();

const mongoose = require('mongoose');
const { setTimeout: delay } = require('timers/promises');
const { initSocket } = require('./sockets/chatSocket');
const queue = require('./src/queue');
const observability = require('./src/observability/sentry');
const {
  startReminderScheduler,
  stopReminderSchedulers,
} = require('./services/followUpReminder.service');
const { loadEnv } = require('./src/config/loadEnv');
const { createApp } = require('./src/app/createApp');
const {
  buildMongoOptions,
  buildMongoRetrySettings,
  clearLastMongoError,
  configureMongoRuntime,
  getMongoRuntimeState,
  markMongoConnectAttempt,
  markMongoConnected,
  markMongoDisconnected,
  serializeMongoError,
  setLastMongoError,
} = require('./src/config/mongoRuntime');
const {
  bootstrapSuperAdmin,
  getSuperAdminBootstrapConfig,
  shouldBootstrapSuperAdminOnStartup,
} = require('./src/modules/auth/superAdminBootstrap');
const EmailService = require('./utils/EmailService');

const { NODE_ENV, PORT } = loadEnv();
configureMongoRuntime({
  mongoUri: process.env.MONGO_URI,
  dnsServers: process.env.MONGO_DNS_SERVERS,
  logger: console,
});

const mongoOptions = buildMongoOptions(process.env);
const { retryDelayMs: mongoRetryDelayMs, startupMaxAttempts } =
  buildMongoRetrySettings(process.env);

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! Shutting down...');
  console.error(err.name, err.message);
  console.error(err.stack);
  observability.captureException(err, { module: 'process.uncaughtException' });
  observability.flush(2000).finally(() => process.exit(1));
});

process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! Shutting down...');
  console.error(err?.name || 'UnhandledRejection', err?.message);
  console.error(err?.stack);
  observability.captureException(err, { module: 'process.unhandledRejection' });
  observability.flush(2000).finally(() => process.exit(1));
});

const { app, allowedOrigins } = createApp({ nodeEnv: NODE_ENV });

const tracer = require('./utils/tracer');
const errorHandler = require('./middleware/errorHandler');

app.use(tracer.middleware());
app.use(errorHandler);

let server = null;
let io = null;

let isShuttingDown = false;
const isMongoConfigured = Boolean(process.env.MONGO_URI);
let isMongoConnecting = false;
let mongoRetryHandle = null;
let reminderSchedulerStarted = false;
let stopReminderScheduler = () => {};
let hasAttemptedStartupSuperAdminBootstrap = false;

const startupSuperAdminBootstrapConfig = getSuperAdminBootstrapConfig(process.env);
const startupBootstrapEnabled = shouldBootstrapSuperAdminOnStartup(process.env);

const ensureReminderScheduler = () => {
  if (reminderSchedulerStarted) {
    return;
  }

  stopReminderScheduler = startReminderScheduler();
  reminderSchedulerStarted = true;
};

const haltReminderScheduler = () => {
  if (!reminderSchedulerStarted) {
    return;
  }

  stopReminderScheduler();
  stopReminderScheduler = () => {};
  reminderSchedulerStarted = false;
};

const maybeBootstrapSuperAdmin = async () => {
  if (!startupSuperAdminBootstrapConfig) {
    console.log('[startup] Super admin bootstrap skipped: SUPERADMIN_EMAIL not configured.');
    return;
  }

  if (!startupBootstrapEnabled) {
    console.log(
      '[startup] Super admin bootstrap skipped: set SUPERADMIN_BOOTSTRAP_ON_STARTUP=true to allow manual recovery bootstrap.'
    );
    return;
  }

  if (hasAttemptedStartupSuperAdminBootstrap) {
    return;
  }

  hasAttemptedStartupSuperAdminBootstrap = true;
  console.log('[startup] Super admin bootstrap allowed: executing explicit recovery bootstrap.');

  try {
    const result = await bootstrapSuperAdmin(startupSuperAdminBootstrapConfig);
    console.log(
      `[startup] Super admin bootstrap ${result.action} for ${result.email} (${result.companyName}).`
    );
  } catch (error) {
    console.warn(`[startup] Super admin bootstrap skipped: ${error.message}`);
  }
};

const logMongoError = (err) => {
  const mongoRuntime = getMongoRuntimeState();
  const serialized = serializeMongoError(err);

  console.error(`MongoDB connection error [${mongoRuntime.targetHost}]`);
  console.error('Name:', serialized?.name || err.name);
  if (serialized?.code) {
    console.error('Code:', serialized.code);
  }
  if (serialized?.hostname) {
    console.error('Host:', serialized.hostname);
  }
  if (serialized?.cause) {
    console.error('Cause:', serialized.cause);
  }
  if (err.stack) {
    console.error(err.stack);
  }
  console.error('MongoDB connection error:', serialized?.message || err.message);
};

const scheduleMongoReconnect = () => {
  if (isShuttingDown || mongoRetryHandle) {
    return;
  }

  console.warn(
    `Retrying MongoDB connection in ${mongoRetryDelayMs / 1000} seconds...`
  );
  mongoRetryHandle = setTimeout(() => {
    mongoRetryHandle = null;
    void connectMongo();
  }, mongoRetryDelayMs);
};

const connectMongo = async () => {
  if (!isMongoConfigured) {
    console.warn(
      'MONGO_URI not set; skipping MongoDB connection (health will show warning).'
    );
    return;
  }

  if (
    isShuttingDown ||
    isMongoConnecting ||
    mongoose.connection.readyState === 1 ||
    mongoose.connection.readyState === 2
  ) {
    return;
  }

  isMongoConnecting = true;

  try {
    const maxAttempts = server ? 1 : startupMaxAttempts;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      markMongoConnectAttempt();

      try {
        await mongoose.connect(process.env.MONGO_URI, mongoOptions);
        clearLastMongoError();
        markMongoConnected();
        console.log(
          `MongoDB connected successfully [${getMongoRuntimeState().targetHost}] (attempt ${attempt}/${maxAttempts})`
        );
        await maybeBootstrapSuperAdmin();
        ensureReminderScheduler();
        return;
      } catch (err) {
        setLastMongoError(err);
        logMongoError(err);

        if (attempt >= maxAttempts) {
          throw err;
        }

        console.warn(
          `Retrying MongoDB startup connection in ${mongoRetryDelayMs / 1000} seconds...`
        );
        await mongoose.disconnect().catch(() => {});
        await delay(mongoRetryDelayMs);
      }
    }
  } catch (err) {
    if (server) {
      scheduleMongoReconnect();
      return;
    }

    throw err;
  } finally {
    isMongoConnecting = false;
  }
};

mongoose.connection.on('connected', () => {
  markMongoConnected();
  ensureReminderScheduler();
});

mongoose.connection.on('error', (error) => {
  setLastMongoError(error);
  logMongoError(error);
});

mongoose.connection.on('disconnected', () => {
  markMongoDisconnected();

  if (isShuttingDown) {
    return;
  }

  if (!server) {
    return;
  }

  console.warn('MongoDB disconnected.');
  haltReminderScheduler();
  scheduleMongoReconnect();
});

const closeHttpServer = async () => {
  if (!server) {
    return;
  }

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  console.log('HTTP server closed.');
};

const closeMongoConnection = async () => {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.connection.close();
  console.log('MongoDB connection closed.');
};

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`\n${signal} received. Closing server gracefully...`);

  if (mongoRetryHandle) {
    clearTimeout(mongoRetryHandle);
    mongoRetryHandle = null;
  }

  haltReminderScheduler();
  stopReminderSchedulers();

  try {
    if (io) {
      io.close();
    }

    await closeHttpServer();
    await queue.shutdown();
    await observability.flush(2000);
    await closeMongoConnection();
    process.exit(0);
  } catch (error) {
    console.error('Graceful shutdown failed.', error);
    observability.captureException(error, { module: 'shutdown' });
    await observability.flush(1000);
    process.exit(1);
  }
};

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

const startServer = async () => {
  await connectMongo();

  await new Promise((resolve, reject) => {
    server = app.listen(PORT, () => {
      const mongoRuntime = getMongoRuntimeState();

      console.log(`Server running on port ${PORT} [${NODE_ENV}]`);
      console.log(`Allowed web origins: ${allowedOrigins.join(', ')}`);
      console.log(`MongoDB target host: ${mongoRuntime.targetHost}`);
      console.log(
        `MongoDB DNS servers: ${mongoRuntime.dnsServers.join(', ') || 'system-default'}`
      );
      resolve();
    });

    server.on('error', reject);
  });

  io = initSocket(server);

  // Start the BullMQ workers if the queue infrastructure is configured. No-op otherwise.
  queue.startWorkers();

  void EmailService.reportStartupStatus({
    failOnError: false,
    verifySmtp: NODE_ENV === 'production',
    reason: 'startup',
  });
};

startServer().catch((error) => {
  console.error('Server startup failed:', error.message);
  process.exit(1);
});
