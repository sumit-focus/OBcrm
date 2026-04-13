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

const ensureReminderScheduler = () => {
  if (reminderSchedulerStarted) {
    return;
  }

  stopReminderScheduler = startReminderScheduler();
  reminderSchedulerStarted = true;
};

const maybeBootstrapSuperAdmin = async () => {
  if (!shouldBootstrapSuperAdminOnStartup(process.env)) {
    return;
  }

  if (hasAttemptedStartupSuperAdminBootstrap) {
    return;
  }

  hasAttemptedStartupSuperAdminBootstrap = true;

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

const shutdown = (signal) => {
  isShuttingDown = true;
  console.log(`\n${signal} received. Closing server gracefully...`);

  if (mongoRetryHandle) {
    clearTimeout(mongoRetryHandle);
    mongoRetryHandle = null;
  }

  if (io) {
    io.close();
  }

  stopReminderScheduler();
  stopReminderSchedulers();

  if (server) {
    server.close(() => {
      console.log('HTTP server closed.');
      mongoose.connection.close(false, () => {
        console.log('MongoDB connection closed.');
        process.exit(0);
      });
    });
    return;
  }

  mongoose.connection.close(false, () => {
    console.log('MongoDB connection closed.');
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

const startServer = async () => {
  await EmailService.reportStartupStatus({
    failOnError: NODE_ENV === 'production',
    verifySmtp: NODE_ENV === 'production',
  });

  server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT} [${NODE_ENV}]`);
    console.log(`Allowed web origins: ${allowedOrigins.join(', ')}`);
    console.log(`MongoDB target host: ${mongoTarget}`);
  });

  io = initSocket(server);
  void connectMongo();
};

startServer().catch((error) => {
  console.error('Email startup check failed:', error.message);
  process.exit(1);
});
