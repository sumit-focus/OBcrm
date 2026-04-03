'use client';

export const STORAGE_KEYS = {
  token: 'token',
  refreshToken: 'refreshToken',
  user: 'user',
  tenantId: 'tenantId',
};

export const AUTH_EXPIRED_EVENT = 'trust-education:auth-expired';

const FRONTEND_SESSION_COOKIE = 'token';
const FRONTEND_SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const canUseBrowserStorage = () => typeof window !== 'undefined';
const canUseDocumentCookie = () =>
  typeof document !== 'undefined' && typeof document.cookie === 'string';
const isJwtValue = (value) => typeof value === 'string' && value.split('.').length === 3;

const getFrontendSessionCookie = () => {
  if (!canUseDocumentCookie()) {
    return null;
  }

  const cookieEntry = document.cookie
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${FRONTEND_SESSION_COOKIE}=`));

  if (!cookieEntry) {
    return null;
  }

  const rawValue = cookieEntry.slice(FRONTEND_SESSION_COOKIE.length + 1);
  const decodedValue = decodeURIComponent(rawValue || '');
  return isJwtValue(decodedValue) ? decodedValue : null;
};

const setFrontendSessionCookie = (token) => {
  if (!canUseDocumentCookie() || !isJwtValue(token)) {
    return;
  }

  document.cookie = [
    `${FRONTEND_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${FRONTEND_SESSION_COOKIE_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
    'Secure',
  ].join('; ');
};

const clearFrontendSessionCookie = () => {
  if (!canUseDocumentCookie()) {
    return;
  }

  document.cookie = [
    `${FRONTEND_SESSION_COOKIE}=`,
    'Path=/',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'SameSite=Lax',
    'Secure',
  ].join('; ');
};

export const getStoredToken = () => {
  if (!canUseBrowserStorage()) {
    return null;
  }

  return getFrontendSessionCookie();
};

export const getStoredRefreshToken = () => {
  if (!canUseBrowserStorage()) {
    return null;
  }

  return null;
};

export const getStoredUser = () => {
  if (!canUseBrowserStorage()) {
    return null;
  }

  const rawUser = localStorage.getItem(STORAGE_KEYS.user);
  if (!rawUser) {
    return null;
  }

  try {
    return JSON.parse(rawUser);
  } catch (error) {
    console.error('Failed to parse stored user session', error);
    localStorage.removeItem(STORAGE_KEYS.user);
    return null;
  }
};

export const getStoredTenantId = () => {
  if (!canUseBrowserStorage()) {
    return null;
  }

  return localStorage.getItem(STORAGE_KEYS.tenantId);
};

export const getStoredSession = () => ({
  token: getStoredToken(),
  refreshToken: null,
  user: getStoredUser(),
  tenantId: getStoredTenantId(),
});

export const setStoredSession = ({ token, refreshToken, user, tenantId }) => {
  if (!canUseBrowserStorage()) {
    return;
  }

  if (isJwtValue(token)) {
    setFrontendSessionCookie(token);
  }

  if (user) {
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.user);
  }

  const nextTenantId = tenantId || user?.tenantId || user?.companyId;
  if (nextTenantId) {
    localStorage.setItem(STORAGE_KEYS.tenantId, String(nextTenantId));
  } else {
    localStorage.removeItem(STORAGE_KEYS.tenantId);
  }
};

export const clearStoredSession = () => {
  if (!canUseBrowserStorage()) {
    return;
  }

  clearFrontendSessionCookie();
  localStorage.removeItem(STORAGE_KEYS.user);
  localStorage.removeItem(STORAGE_KEYS.tenantId);
};

export const emitAuthExpired = (detail = {}) => {
  if (!canUseBrowserStorage()) {
    return;
  }

  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail }));
};
