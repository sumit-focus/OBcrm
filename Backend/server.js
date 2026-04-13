const mongoose = require('mongoose');
const { initSocket } = require('./sockets/chatSocket');
const {
  startReminderScheduler,
  stopReminderSchedulers,
} = require('./services/followUpReminder.service');
const { loadEnv } = require('./src/config/loadEnv');
const { createApp } = require('./src/app/createApp');
const {
  bootstrapSuperAdmin,
  getSuperAdminBootstrapConfig,
  shouldBootstrapSuperAdminOnStartup,
} = require('./src/modules/auth/superAdminBootstrap');
const EmailService = require('./utils/EmailService');

const { NODE_ENV, PORT } = loadEnv();
const mongoTarget =
  process.env.MONGO_URI?.split('@')[1]?.split('/')[0] || 'unknown-host';
const mongoOptions = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
};
const mongoRetryDelayMs = Math.max(
  Number(process.env.MONGO_CONNECT_RETRY_DELAY_MS || 5000),
  1000
);

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! Shutting down...');
  console.error(err.name, err.message);
  console.error(err.stack);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! Shutting down...');
  console.error(err.name, err.message);
  console.error(err.stack);
  process.exit(1);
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
  console.error(`MongoDB connection error [${mongoTarget}]`);
  console.error('Name:', err.name);
  if (err.cause?.message) {
    console.error('Cause:', err.cause.message);
  }
  if (err.stack) {
    console.error(err.stack);
  }
  console.error('MongoDB connection error:', err.message);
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
    mongoose.connection.readyState === 1
  ) {
    return;
  }

  isMongoConnecting = true;

  try {
    await mongoose.connect(process.env.MONGO_URI, mongoOptions);
    console.log('MongoDB connected successfully');
    await maybeBootstrapSuperAdmin();
    ensureReminderScheduler();
  } catch (err) {
    logMongoError(err);
    scheduleMongoReconnect();
  } finally {
    isMongoConnecting = false;
  }
};

mongoose.connection.on('connected', () => {
  ensureReminderScheduler();
});

mongoose.connection.on('disconnected', () => {
  if (isShuttingDown) {
    return;
  }

  console.warn('MongoDB disconnected.');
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

  stopReminderScheduler();
  stopReminderSchedulers();

  try {
    if (io) {
      io.close();
    }

    await closeHttpServer();
    await closeMongoConnection();
    process.exit(0);
  } catch (error) {
    console.error('Graceful shutdown failed.', error);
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
  await new Promise((resolve, reject) => {
    server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT} [${NODE_ENV}]`);
      console.log(`Allowed web origins: ${allowedOrigins.join(', ')}`);
      console.log(`MongoDB target host: ${mongoTarget}`);
      resolve();
    });

    server.on('error', reject);
  });

  io = initSocket(server);
  void connectMongo();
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
