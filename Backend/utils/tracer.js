const crypto = require('crypto');

const tracer = {
  generateId() {
    return crypto.randomUUID();
  },

  middleware() {
    return (req, res, next) => {
      req.requestId = this.generateId();
      res.set('X-Request-ID', req.requestId);
      next();
    };
  },

  get requestId() {
    return typeof global !== 'undefined' ? global.requestId || 'no-trace' : 'no-trace';
  }
};

module.exports = tracer;

