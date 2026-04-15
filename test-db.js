const fs = require('fs');
const path = require('path');
const dotenv = require('./Backend/node_modules/dotenv');
const mongoose = require('./Backend/node_modules/mongoose');
const {
  buildMongoOptions,
  configureMongoRuntime,
  getMongoRuntimeState,
  serializeMongoError,
} = require('./Backend/src/config/mongoRuntime');

const loadEnvFiles = () => {
  const envCandidates = [
    path.resolve(__dirname, 'Backend', '.env'),
    path.resolve(__dirname, '.env'),
  ];

  for (const envPath of envCandidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
      return envPath;
    }
  }

  return null;
};

const logMongoFailure = (error) => {
  const serialized = serializeMongoError(error);
  console.error('[test-db] MongoDB connection failed');
  console.error(`Name: ${serialized?.name || error.name || 'Error'}`);
  if (serialized?.code) {
    console.error(`Code: ${serialized.code}`);
  }
  if (serialized?.hostname) {
    console.error(`Host: ${serialized.hostname}`);
  }
  if (serialized?.cause) {
    console.error(`Cause: ${serialized.cause}`);
  }
  console.error(`Message: ${serialized?.message || error.message}`);
  if (error.stack) {
    console.error(error.stack);
  }
};

const main = async () => {
  const loadedEnvFile = loadEnvFiles();
  const mongoUri = String(process.env.MONGO_URI || '').trim();

  if (!mongoUri) {
    throw new Error('MONGO_URI is required to run test-db.js');
  }

  const runtimeState = configureMongoRuntime({
    mongoUri,
    dnsServers: process.env.MONGO_DNS_SERVERS,
    logger: console,
  });

  console.log(`[test-db] Loaded env file: ${loadedEnvFile || 'none'}`);
  console.log(`[test-db] Mongo target host: ${runtimeState.targetHost}`);
  console.log(
    `[test-db] Node DNS servers: ${runtimeState.dnsServers.join(', ') || 'system-default'}`
  );

  try {
    await mongoose.connect(mongoUri, buildMongoOptions(process.env));
    const pingResult = await mongoose.connection.db.admin().ping();

    console.log('[test-db] MongoDB connected successfully');
    console.log(`[test-db] Ping result: ${JSON.stringify(pingResult)}`);
    process.exitCode = 0;
  } catch (error) {
    logMongoFailure(error);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

main().catch((error) => {
  logMongoFailure(error);
  process.exit(1);
});
