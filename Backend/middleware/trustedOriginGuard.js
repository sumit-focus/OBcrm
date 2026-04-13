const {
  AUTH_COOKIE_NAME,
  PORTAL_COOKIE_NAMES,
  parseCookies,
} = require('../src/modules/auth/auth.cookie');
const { isOriginAllowed, normalizeOrigin } = require('../utils/origins');
const { logSecurityEvent } = require('../utils/securityLog');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const getRequestOrigin = (req) => {
  const directOrigin = normalizeOrigin(req.get('origin'));
  if (directOrigin) {
    return directOrigin;
  }

  const referer = String(req.get('referer') || '').trim();
  if (!referer) {
    return '';
  }

  try {
    return normalizeOrigin(new URL(referer).origin);
  } catch (error) {
    return '';
  }
};

const hasSessionCookie = (req) => {
  const cookies = parseCookies(req?.headers?.cookie);
  const sessionCookieNames = [
    AUTH_COOKIE_NAME,
    ...Object.values(PORTAL_COOKIE_NAMES || {}),
  ];

  return sessionCookieNames.some((cookieName) => Boolean(cookies[cookieName]));
};

const enforceTrustedOriginForCookieAuth =
  ({ allowedOrigins = [] } = {}) =>
    (req, res, next) => {
      if (SAFE_METHODS.has(String(req.method || 'GET').toUpperCase())) {
        return next();
      }

      if (!hasSessionCookie(req)) {
        return next();
      }

      const requestOrigin = getRequestOrigin(req);
      if (!requestOrigin && (process.env.NODE_ENV || 'development') !== 'production') {
        return next();
      }

      if (requestOrigin && isOriginAllowed(requestOrigin, allowedOrigins)) {
        return next();
      }

      logSecurityEvent('csrf_origin_blocked', {
        method: req.method,
        path: req.originalUrl || req.url,
        origin: requestOrigin || 'missing',
        ip: req.ip,
      });

      return res.status(403).json({
        success: false,
        message: 'Request origin is not trusted for this authenticated action.',
      });
    };

module.exports = {
  enforceTrustedOriginForCookieAuth,
};
