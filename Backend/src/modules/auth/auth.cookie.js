const AUTH_COOKIE_NAME = process.env.AUTH_COOKIE_NAME || 'token';
const DEFAULT_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_IMPERSONATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const isProduction = () => (process.env.NODE_ENV || 'development') === 'production';

const getCookieOptions = ({ maxAgeMs } = {}) => {
  const hasFiniteMaxAge = Number.isFinite(maxAgeMs);
  const production = isProduction();

  return {
    httpOnly: true,
    // Secure + SameSite=None in production for cross-site cookies; relax in non-HTTPS test/dev to keep tests working.
    secure: production,
    sameSite: production ? 'none' : 'lax',
    path: '/',
    ...(hasFiniteMaxAge ? { maxAge: maxAgeMs } : {}),
  };
};

const parseCookies = (cookieHeader = '') =>
  String(cookieHeader || '')
    .split(';')
    .map((pair) => pair.trim())
    .filter(Boolean)
    .reduce((accumulator, pair) => {
      const separatorIndex = pair.indexOf('=');
      if (separatorIndex <= 0) {
        return accumulator;
      }

      const key = pair.slice(0, separatorIndex).trim();
      const value = pair.slice(separatorIndex + 1).trim();

      if (key) {
        accumulator[key] = decodeURIComponent(value);
      }

      return accumulator;
    }, {});

const getAuthTokenFromRequest = (req) => {
  const header = req?.headers?.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }

  const cookies = parseCookies(req?.headers?.cookie);
  return cookies[AUTH_COOKIE_NAME] || null;
};

const setAuthSessionCookie = (res, token, { maxAgeMs = DEFAULT_SESSION_MAX_AGE_MS } = {}) => {
  if (!res || !token) {
    return;
  }

  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions({ maxAgeMs }));
};

const clearAuthSessionCookie = (res) => {
  if (!res) {
    return;
  }

  res.clearCookie(AUTH_COOKIE_NAME, getCookieOptions());
};

module.exports = {
  AUTH_COOKIE_NAME,
  DEFAULT_SESSION_MAX_AGE_MS,
  DEFAULT_IMPERSONATION_MAX_AGE_MS,
  clearAuthSessionCookie,
  getAuthTokenFromRequest,
  setAuthSessionCookie,
};
