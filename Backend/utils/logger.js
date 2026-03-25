const tracer = require('./tracer');

const logLevels = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

const logger = {
  error(...args) {
    const requestId = tracer.requestId || 'no-trace';
    const obj = { level: 'error', requestId, timestamp: new Date().toISOString(), ...args[0] };
    console.error(JSON.stringify(obj), ...args.slice(1));
  },

  warn(...args) {
    const requestId = tracer.requestId || 'no-trace';
    const obj = { level: 'warn', requestId, timestamp: new Date().toISOString(), ...args[0] };
    console.warn(JSON.stringify(obj), ...args.slice(1));
  },

  info(...args) {
    const requestId = tracer.requestId || 'no-trace';
    const obj = { level: 'info', requestId, timestamp: new Date().toISOString(), ...args[0] };
    console.info(JSON.stringify(obj), ...args.slice(1));
  },

  debug(...args) {
    const requestId = tracer.requestId || 'no-trace';
    const obj = { level: 'debug', requestId, timestamp: new Date().toISOString(), ...args[0] };
    console.debug(JSON.stringify(obj), ...args.slice(1));
  }
};

module.exports = logger;

