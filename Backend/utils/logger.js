const tracer = require('./tracer');
const fs = require('fs');
const path = require('path');

const logLevels = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

// Error monitoring storage
const errorLogDir = path.join(__dirname, '../logs');
const maxErrorLogs = 100; // Keep only last 100 errors

// Ensure logs directory exists
if (!fs.existsSync(errorLogDir)) {
  fs.mkdirSync(errorLogDir, { recursive: true });
}

// Error monitoring functions
const saveErrorToLog = (errorData) => {
  try {
    const errorLogFile = path.join(errorLogDir, 'errors.json');
    let errors = [];

    // Read existing errors
    if (fs.existsSync(errorLogFile)) {
      const existingData = fs.readFileSync(errorLogFile, 'utf8');
      errors = JSON.parse(existingData);
    }

    // Add new error
    errors.push({
      ...errorData,
      id: Date.now().toString(),
      timestamp: new Date().toISOString()
    });

    // Keep only last N errors
    if (errors.length > maxErrorLogs) {
      errors = errors.slice(-maxErrorLogs);
    }

    // Write back to file
    fs.writeFileSync(errorLogFile, JSON.stringify(errors, null, 2));
  } catch (err) {
    console.error('Failed to save error log:', err.message);
  }
};

const getErrorStats = () => {
  try {
    const errorLogFile = path.join(errorLogDir, 'errors.json');
    if (!fs.existsSync(errorLogFile)) {
      return { total: 0, recent: [], byType: {} };
    }

    const errors = JSON.parse(fs.readFileSync(errorLogFile, 'utf8'));
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const recentErrors = errors.filter((err) => new Date(err.timestamp) > oneHourAgo);
    const errorsByType = errors.reduce((acc, err) => {
      const type = err.type || 'unknown';
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {});

    return {
      total: errors.length,
      recent: recentErrors.length,
      byType: errorsByType,
      lastError: errors[errors.length - 1]
    };
  } catch (err) {
    return { total: 0, recent: [], byType: {}, error: err.message };
  }
};

const logger = {
  error(...args) {
    const requestId = tracer.requestId || 'no-trace';
    const errorData = {
      level: 'error',
      requestId,
      timestamp: new Date().toISOString(),
      ...args[0]
    };

    console.error(JSON.stringify(errorData), ...args.slice(1));

    // Save to error monitoring
    saveErrorToLog(errorData);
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
  },

  // Error monitoring methods
  getErrorStats,
  getRecentErrors: (limit = 10) => {
    try {
      const errorLogFile = path.join(errorLogDir, 'errors.json');
      if (!fs.existsSync(errorLogFile)) {
        return [];
      }

      const errors = JSON.parse(fs.readFileSync(errorLogFile, 'utf8'));
      return errors.slice(-limit).reverse();
    } catch (err) {
      return [];
    }
  },
  clearErrorLogs: () => {
    try {
      const errorLogFile = path.join(errorLogDir, 'errors.json');
      if (fs.existsSync(errorLogFile)) {
        fs.unlinkSync(errorLogFile);
      }
      return true;
    } catch (err) {
      return false;
    }
  }
};

module.exports = logger;

