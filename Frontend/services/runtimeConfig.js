'use client';

const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api';
const BROWSER_PROXY_API_PATH = '/backend-api';
const trimTrailingSlash = (value = '') => String(value).replace(/\/+$/, '');
const hasApiSuffix = (value = '') => /\/api$/i.test(value);

const normalizeConfiguredApiUrl = (value = '') => {
  const trimmed = trimTrailingSlash(value);

  if (!trimmed) {
    return '';
  }

  if (trimmed.startsWith('/')) {
    return hasApiSuffix(trimmed) ? trimmed : `${trimmed}/api`;
  }

  try {
    const parsed = new URL(trimmed);
    const normalizedPath = trimTrailingSlash(parsed.pathname || '');

    if (!normalizedPath) {
      parsed.pathname = '/api';
      return trimTrailingSlash(parsed.toString());
    }

    return trimTrailingSlash(parsed.toString());
  } catch (error) {
    return trimmed;
  }
};

export const getApiBaseUrl = () => {
  const configuredUrl =
    process.env.NEXT_PUBLIC_API_URL || process.env.REACT_APP_API_URL || '';
  const normalizedConfiguredUrl = normalizeConfiguredApiUrl(configuredUrl);

  if (typeof window !== 'undefined') {
    return BROWSER_PROXY_API_PATH;
  }

  if (normalizedConfiguredUrl) {
    return normalizedConfiguredUrl;
  }

  if (process.env.NODE_ENV !== 'production') {
    return DEFAULT_LOCAL_API_URL;
  }

  return '';
};

export const getSocketBaseUrl = () => {
  const apiBaseUrl = getApiBaseUrl();

  if (!apiBaseUrl || apiBaseUrl.startsWith('/')) {
    return undefined;
  }

  return apiBaseUrl.replace(/\/api$/i, '') || undefined;
};
