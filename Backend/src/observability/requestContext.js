// Request-scoped context using AsyncLocalStorage. Carries correlation ID, user,
// tenant and other per-request values across async boundaries so logs and Sentry
// breadcrumbs are correlated even from deep service calls.

const { AsyncLocalStorage } = require('node:async_hooks');
const crypto = require('node:crypto');

const storage = new AsyncLocalStorage();

const getStore = () => storage.getStore() || null;

const get = (key, fallback) => {
  const store = getStore();
  if (!store) return fallback;
  return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : fallback;
};

const enrich = (data = {}) => {
  const store = getStore();
  if (!store) return;
  Object.assign(store, data);
};

const middleware = () => (req, res, next) => {
  const incoming = req.get?.('X-Request-ID');
  const requestId = incoming && incoming.length <= 200 ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-ID', requestId);

  const initial = {
    requestId,
    method: req.method,
    path: req.originalUrl || req.url,
    startedAt: Date.now(),
  };

  storage.run(initial, () => {
    req.requestId = requestId;
    next();
  });
};

const enrichFromAuth = (req) => {
  if (!req?.user) return;
  enrich({
    userId: req.userId || req.user._id || req.user.id || null,
    role: req.user.role || req.user.primaryRoleKey || null,
    tenantId: req.tenantId || req.companyId || null,
    companyId: req.companyId || null,
  });
};

module.exports = { storage, getStore, get, enrich, middleware, enrichFromAuth };
