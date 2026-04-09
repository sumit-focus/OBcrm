'use client';

import {
  LEGACY_FRONTEND_TOKEN_COOKIE,
  WORKSPACE_SESSION_COOKIE,
  getWorkspaceValueFromUser,
  normalizeWorkspaceValue,
} from './authWorkspace';

export const STORAGE_KEYS = {
  token: 'token',
  refreshToken: 'refreshToken',
  user: 'user',
  tenantId: 'tenantId',
};

export const AUTH_EXPIRED_EVENT = 'trust-education:auth-expired';

const FRONTEND_SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const canUseBrowserStorage = () => typeof window !== 'undefined';
const canUseDocumentCookie = () =>
  typeof document !== 'undefined' && typeof document.cookie === 'string';
const isJwtValue = (value) => typeof value === 'string' && value.split('.').length === 3;
const shouldUseSecureCookie = () =>
  typeof window !== 'undefined' && window.location?.protocol === 'https:';

const getCookieValue = (cookieName) => {
  if (!canUseDocumentCookie()) {
    return null;
  }

  const cookieEntry = document.cookie
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${cookieName}=`));

  if (!cookieEntry) {
    return null;
  }

  const rawValue = cookieEntry.slice(cookieName.length + 1);
  return decodeURIComponent(rawValue || '');
};

const setCookieValue = (cookieName, value) => {
  if (!canUseDocumentCookie()) {
    return;
  }

  const cookieParts = [
    `${cookieName}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${FRONTEND_SESSION_COOKIE_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
  ];

  if (shouldUseSecureCookie()) {
    cookieParts.push('Secure');
  }

  document.cookie = cookieParts.join('; ');
};

const clearCookieValue = (cookieName) => {
  if (!canUseDocumentCookie()) {
    return;
  }

  const cookieParts = [
    `${cookieName}=`,
    'Path=/',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'SameSite=Lax',
  ];

  if (shouldUseSecureCookie()) {
    cookieParts.push('Secure');
  }

  document.cookie = cookieParts.join('; ');
};

const getLegacyFrontendTokenCookie = () => {
  const value = getCookieValue(LEGACY_FRONTEND_TOKEN_COOKIE);
  return isJwtValue(value) ? value : null;
};

const clearLegacyFrontendTokenCookie = () => {
  clearCookieValue(LEGACY_FRONTEND_TOKEN_COOKIE);
};

const getWorkspaceSessionCookie = () =>
  normalizeWorkspaceValue(getCookieValue(WORKSPACE_SESSION_COOKIE));

const setWorkspaceSessionCookie = (workspaceValue) => {
  const normalizedWorkspace = normalizeWorkspaceValue(workspaceValue);

  if (!normalizedWorkspace) {
    clearCookieValue(WORKSPACE_SESSION_COOKIE);
    return;
  }

  setCookieValue(WORKSPACE_SESSION_COOKIE, normalizedWorkspace);
};

export const getStoredToken = () => {
  if (!canUseBrowserStorage()) {
    return null;
  }

  const storedToken = window.localStorage.getItem(STORAGE_KEYS.token);
  if (isJwtValue(storedToken)) {
    return storedToken;
  }

  const legacyCookieToken = getLegacyFrontendTokenCookie();
  if (legacyCookieToken) {
    window.localStorage.setItem(STORAGE_KEYS.token, legacyCookieToken);
    clearLegacyFrontendTokenCookie();
    return legacyCookieToken;
  }

  return null;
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
  workspace: getWorkspaceSessionCookie(),
});

export const setStoredSession = (session = {}) => {
  if (!canUseBrowserStorage()) {
    return;
  }

  const { token, user, tenantId } = session;

  if (typeof token === 'string' && isJwtValue(token)) {
    window.localStorage.setItem(STORAGE_KEYS.token, token);
    clearLegacyFrontendTokenCookie();
  } else if (token === null) {
    window.localStorage.removeItem(STORAGE_KEYS.token);
  }

  if (user) {
    localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    setWorkspaceSessionCookie(getWorkspaceValueFromUser(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.user);
    if (token === null) {
      clearCookieValue(WORKSPACE_SESSION_COOKIE);
    }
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

  clearCookieValue(WORKSPACE_SESSION_COOKIE);
  clearLegacyFrontendTokenCookie();
  localStorage.removeItem(STORAGE_KEYS.token);
  localStorage.removeItem(STORAGE_KEYS.user);
  localStorage.removeItem(STORAGE_KEYS.tenantId);
};

export const emitAuthExpired = (detail = {}) => {
  if (!canUseBrowserStorage()) {
    return;
  }

  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail }));
};
