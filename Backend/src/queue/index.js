// Job queue facade. Wraps BullMQ + ioredis when both are installed and a Redis
// URL is configured. When the dependencies or REDIS_URL are missing, every
// `enqueue` call falls back to in-process synchronous execution so the system
// keeps working in dev / single-instance deploys without a queue.
//
// Configuration env vars:
//   REDIS_URL                       — required to enable the queue (e.g. redis://default:pwd@host:6379)
//   QUEUE_CONCURRENCY               — int, default 5 (per-worker concurrency)
//   QUEUE_DEFAULT_ATTEMPTS          — int, default 5
//   QUEUE_DEFAULT_BACKOFF_MS        — int, default 5000 (exponential base)

const structuredLogger = require('../observability/structuredLogger');
const sentry = require('../observability/sentry');

let bullmq = null;
let RedisCtor = null;
const tryLoad = () => {
  if (bullmq !== null) return;
  try {
    bullmq = require('bullmq');
    RedisCtor = require('ioredis');
  } catch (error) {
    bullmq = false;
    RedisCtor = false;
  }
};

const redisUrlConfigured = () => Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim());
const isEnabled = () => {
  tryLoad();
  return Boolean(bullmq && RedisCtor && redisUrlConfigured());
};

let connection = null;
const getConnection = () => {
  if (!isEnabled()) return null;
  if (connection) return connection;
  connection = new RedisCtor(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  connection.on('error', (error) => {
    structuredLogger.error({ msg: 'redis_connection_error', error: { message: error.message, stack: error.stack } });
  });
  return connection;
};

const queues = new Map();
const workers = new Map();

const QUEUE_NAMES = Object.freeze({
  EMAIL: 'obcrms.email',
  AUTOMATION: 'obcrms.automation',
  REMINDER: 'obcrms.reminder',
  INTELLIGENCE: 'obcrms.intelligence',
});

const getQueue = (name) => {
  if (!isEnabled()) return null;
  if (queues.has(name)) return queues.get(name);
  const q = new bullmq.Queue(name, { connection: getConnection() });
  queues.set(name, q);
  return q;
};

const defaultJobOptions = () => ({
  attempts: Number(process.env.QUEUE_DEFAULT_ATTEMPTS || 5),
  backoff: {
    type: 'exponential',
    delay: Number(process.env.QUEUE_DEFAULT_BACKOFF_MS || 5000),
  },
  removeOnComplete: { count: 1000, age: 24 * 3600 },
  removeOnFail: { count: 5000, age: 7 * 24 * 3600 },
});

// Inline handlers used when the queue is not configured (dev / no-Redis).
// Each entry is `{ jobName: handler(data) }`. Workers re-use the same map so
// the *same* code path runs whether the job is processed inline or by a worker.
const handlers = new Map();
const registerHandler = (jobName, handler) => handlers.set(jobName, handler);

const runHandlerInline = async (jobName, data) => {
  const handler = handlers.get(jobName);
  if (!handler) {
    structuredLogger.warn({ msg: 'queue_handler_missing', jobName });
    return null;
  }
  try {
    return await handler(data);
  } catch (error) {
    structuredLogger.error({ msg: 'queue_inline_handler_failed', jobName, error: { message: error.message, stack: error.stack } });
    sentry.captureException(error, { module: 'queue.inline', extras: { jobName } });
    throw error;
  }
};

const enqueue = async (queueName, jobName, data, options = {}) => {
  const q = getQueue(queueName);
  if (!q) {
    return runHandlerInline(jobName, data);
  }
  return q.add(jobName, data, { ...defaultJobOptions(), ...options });
};

const buildWorker = (queueName, processor) => {
  if (!isEnabled()) return null;
  if (workers.has(queueName)) return workers.get(queueName);

  const worker = new bullmq.Worker(
    queueName,
    async (job) => processor(job.name, job.data, job),
    {
      connection: getConnection(),
      concurrency: Number(process.env.QUEUE_CONCURRENCY || 5),
      autorun: true,
    }
  );

  worker.on('failed', (job, error) => {
    structuredLogger.error({
      msg: 'queue_job_failed',
      queue: queueName,
      jobName: job?.name,
      jobId: job?.id,
      attempts: job?.attemptsMade,
      error: { message: error?.message, stack: error?.stack },
    });
    sentry.captureException(error, {
      module: 'queue.worker',
      extras: { queue: queueName, jobName: job?.name, jobId: job?.id },
    });
  });

  worker.on('error', (error) => {
    structuredLogger.error({ msg: 'queue_worker_error', queue: queueName, error: { message: error?.message } });
  });

  workers.set(queueName, worker);
  return worker;
};

let workersStarted = false;
const startWorkers = () => {
  if (workersStarted) return;
  workersStarted = true;

  if (!isEnabled()) {
    structuredLogger.info({ msg: 'queue_disabled', reason: 'redis_or_bullmq_missing' });
    return;
  }

  // Eagerly require the job-route module which registers handlers + workers.
  // Done here (not at top of file) to avoid a circular load on cold start.
  // eslint-disable-next-line global-require
  require('./jobs');

  // Spin up a worker per queue using the shared handler registry.
  Object.values(QUEUE_NAMES).forEach((queueName) => {
    buildWorker(queueName, async (jobName, data) => runHandlerInline(jobName, data));
  });

  structuredLogger.info({ msg: 'queue_workers_started', queues: Object.values(QUEUE_NAMES) });
};

const isHealthy = () => {
  if (!isEnabled()) return false;
  return connection && connection.status === 'ready';
};

const shutdown = async () => {
  for (const w of workers.values()) {
    try { await w.close(); } catch { /* swallow */ }
  }
  for (const q of queues.values()) {
    try { await q.close(); } catch { /* swallow */ }
  }
  if (connection) {
    try { await connection.quit(); } catch { /* swallow */ }
  }
  workers.clear();
  queues.clear();
  connection = null;
  workersStarted = false;
};

module.exports = {
  QUEUE_NAMES,
  isEnabled,
  isHealthy,
  enqueue,
  registerHandler,
  startWorkers,
  shutdown,
};
