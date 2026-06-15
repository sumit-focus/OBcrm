// Backward-compatible wrapper around the new AsyncLocalStorage-based request
// context. Existing callers keep working (`tracer.middleware()`, `tracer.requestId`)
// but the underlying state is now propagated correctly across async hops.

const crypto = require('crypto');
const requestContext = require('../src/observability/requestContext');

const tracer = {
  generateId() {
    return crypto.randomUUID();
  },

  middleware() {
    return requestContext.middleware();
  },

  get requestId() {
    return requestContext.get('requestId') || 'no-trace';
  },
};

module.exports = tracer;

