const AUTH_COOKIE_NAME = process.env.AUTH_COOKIE_NAME || 'token';
const PORTAL_COOKIE_NAMES = {
  student: process.env.STUDENT_PORTAL_COOKIE_NAME || 'portal_student_token',
  agent: process.env.AGENT_PORTAL_COOKIE_NAME || 'portal_agent_token',
};
const DEFAULT_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_IMPERSONATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const isProduction = () => (process.env.NODE_ENV || 'development') === 'production';

const getCookieOptions = ({ maxAgeMs } = {}) => {
  const hasFiniteMaxAge = Number.isFinite(maxAgeMs);
  const production = isProduction();

  return {
    httpOnly: true,
    // The frontend and API are hosted on different origins, so production cookies must remain cross-site.
    // State-changing cookie-authenticated requests are separately protected with trusted Origin checks.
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

const getCookieNames = (cookieNames = []) => {
  const normalizedCookieNames = Array.isArray(cookieNames)
    ? cookieNames.map((value) => String(value || '').trim()).filter(Boolean)
    : [];

  return normalizedCookieNames.length ? normalizedCookieNames : [AUTH_COOKIE_NAME];
};

const getTokenFromCookies = (req, cookieNames = []) => {
  const cookies = parseCookies(req?.headers?.cookie);

  return getCookieNames(cookieNames).reduce((matchedValue, cookieName) => {
    if (matchedValue) {
      return matchedValue;
    }

    return cookies[cookieName] || null;
  }, null);
};

const getAuthTokenFromRequest = (req, { cookieNames = [] } = {}) => {
  const header = req?.headers?.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }

  return getTokenFromCookies(req, cookieNames);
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

const getPortalCookieName = (subjectType = '') =>
  PORTAL_COOKIE_NAMES[String(subjectType || '').trim().toLowerCase()] || null;

const getPortalTokenFromRequest = (req, subjectType) => {
  const portalCookieName = getPortalCookieName(subjectType);
  const cookieNames = portalCookieName ? [portalCookieName] : [];
  return getAuthTokenFromRequest(req, { cookieNames });
};

const setPortalSessionCookie = (
  res,
  token,
  subjectType,
  { maxAgeMs = DEFAULT_SESSION_MAX_AGE_MS } = {}
) => {
  const portalCookieName = getPortalCookieName(subjectType);
  if (!res || !token || !portalCookieName) {
    return;
  }

  res.cookie(portalCookieName, token, getCookieOptions({ maxAgeMs }));
};

const clearPortalSessionCookie = (res, subjectType) => {
  const portalCookieName = getPortalCookieName(subjectType);
  if (!res || !portalCookieName) {
    return;
  }

  res.clearCookie(portalCookieName, getCookieOptions());
};

module.exports = {
  AUTH_COOKIE_NAME,
  DEFAULT_SESSION_MAX_AGE_MS,
  DEFAULT_IMPERSONATION_MAX_AGE_MS,
  clearAuthSessionCookie,
  clearPortalSessionCookie,
  getAuthTokenFromRequest,
  getPortalCookieName,
  getPortalTokenFromRequest,
  parseCookies,
  PORTAL_COOKIE_NAMES,
  setAuthSessionCookie,
  setPortalSessionCookie,
};
