const dns = require('dns');
const mongoose = require('mongoose');

const DEFAULT_PUBLIC_DNS_SERVERS = ['8.8.8.8', '1.1.1.1'];
const LOOPBACK_DNS_SERVERS = new Set(['127.0.0.1', '::1', '0.0.0.0']);
const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const mongoRuntimeState = {
  targetHost: 'unknown-host',
  dnsServers: dns.getServers(),
  dnsOverrideApplied: false,
  connectAttempts: 0,
  lastConnectAttemptAt: null,
  lastConnectedAt: null,
  lastDisconnectedAt: null,
  lastError: null,
};

const normalizePositiveInteger = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

const isSrvMongoUri = (mongoUri = '') =>
  /^mongodb\+srv:\/\//i.test(String(mongoUri || '').trim());

const parseMongoDnsServers = (value = '') =>
  String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

const extractMongoTargetHost = (mongoUri = '') => {
  const match = String(mongoUri || '')
    .trim()
    .match(/^mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?([^,/?#:]+)/i);

  return match?.[1] || 'unknown-host';
};

const serializeMongoError = (error = null) => {
  if (!error) {
    return null;
  }

  return {
    name: error.name || 'Error',
    message: error.message || 'Unknown MongoDB error',
    code: error.code || error.codeName || error.cause?.code || null,
    hostname: error.hostname || error.address || error.cause?.hostname || null,
    cause: error.cause?.message || null,
    timestamp: new Date().toISOString(),
  };
};

const getMongoReadyStateLabel = (readyState = mongoose.connection.readyState) =>
  READY_STATE_LABELS[readyState] || 'unknown';

const getMongoRuntimeState = () => ({
  targetHost: mongoRuntimeState.targetHost,
  dnsServers: [...mongoRuntimeState.dnsServers],
  dnsOverrideApplied: mongoRuntimeState.dnsOverrideApplied,
  connectAttempts: mongoRuntimeState.connectAttempts,
  lastConnectAttemptAt: mongoRuntimeState.lastConnectAttemptAt,
  lastConnectedAt: mongoRuntimeState.lastConnectedAt,
  lastDisconnectedAt: mongoRuntimeState.lastDisconnectedAt,
  lastError: mongoRuntimeState.lastError ? { ...mongoRuntimeState.lastError } : null,
  readyState: mongoose.connection.readyState,
  readyStateLabel: getMongoReadyStateLabel(),
});

const markMongoConnectAttempt = () => {
  mongoRuntimeState.connectAttempts += 1;
  mongoRuntimeState.lastConnectAttemptAt = new Date().toISOString();
};

const markMongoConnected = () => {
  mongoRuntimeState.lastConnectedAt = new Date().toISOString();
  mongoRuntimeState.lastError = null;
};

const markMongoDisconnected = () => {
  mongoRuntimeState.lastDisconnectedAt = new Date().toISOString();
};

const setLastMongoError = (error) => {
  mongoRuntimeState.lastError = serializeMongoError(error);
};

const clearLastMongoError = () => {
  mongoRuntimeState.lastError = null;
};

const shouldAutoOverrideDns = (mongoUri, currentServers = []) =>
  isSrvMongoUri(mongoUri) &&
  (!currentServers.length || currentServers.every((server) => LOOPBACK_DNS_SERVERS.has(server)));

const configureMongoRuntime = ({
  mongoUri = process.env.MONGO_URI,
  dnsServers = process.env.MONGO_DNS_SERVERS,
  logger = console,
} = {}) => {
  mongoose.set('bufferCommands', false);

  mongoRuntimeState.targetHost = extractMongoTargetHost(mongoUri);

  const currentServers = dns.getServers();
  const configuredServers = parseMongoDnsServers(dnsServers);
  const effectiveServers = configuredServers.length
    ? configuredServers
    : shouldAutoOverrideDns(mongoUri, currentServers)
      ? DEFAULT_PUBLIC_DNS_SERVERS
      : [];

  if (effectiveServers.length) {
    dns.setServers(effectiveServers);
    mongoRuntimeState.dnsOverrideApplied = true;

    if (configuredServers.length) {
      logger.warn(
        `[mongo] Using explicit Node DNS servers for Atlas SRV lookups: ${effectiveServers.join(', ')}`
      );
    } else {
      logger.warn(
        `[mongo] Node DNS servers (${currentServers.join(', ') || 'none'}) are not usable for Atlas SRV lookups. Falling back to ${effectiveServers.join(', ')}.`
      );
    }
  } else {
    mongoRuntimeState.dnsOverrideApplied = false;
  }

  mongoRuntimeState.dnsServers = dns.getServers();

  return getMongoRuntimeState();
};

const buildMongoOptions = (env = process.env) => ({
  serverSelectionTimeoutMS: normalizePositiveInteger(
    env.MONGO_SERVER_SELECTION_TIMEOUT_MS,
    10000
  ),
  socketTimeoutMS: normalizePositiveInteger(env.MONGO_SOCKET_TIMEOUT_MS, 45000),
  connectTimeoutMS: normalizePositiveInteger(env.MONGO_CONNECT_TIMEOUT_MS, 10000),
});

const buildMongoRetrySettings = (env = process.env) => ({
  retryDelayMs: Math.max(
    normalizePositiveInteger(env.MONGO_CONNECT_RETRY_DELAY_MS, 5000),
    1000
  ),
  startupMaxAttempts: normalizePositiveInteger(
    env.MONGO_CONNECT_STARTUP_MAX_ATTEMPTS,
    6
  ),
});

module.exports = {
  DEFAULT_PUBLIC_DNS_SERVERS,
  buildMongoOptions,
  buildMongoRetrySettings,
  clearLastMongoError,
  configureMongoRuntime,
  extractMongoTargetHost,
  getMongoReadyStateLabel,
  getMongoRuntimeState,
  isSrvMongoUri,
  markMongoConnectAttempt,
  markMongoConnected,
  markMongoDisconnected,
  parseMongoDnsServers,
  serializeMongoError,
  setLastMongoError,
};
