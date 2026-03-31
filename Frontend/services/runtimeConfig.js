'use client';

const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api';

const trimTrailingSlash = (value = '') =>
  String(value).replace(/\/+$/, '');

export const getApiBaseUrl = () => {
  const configuredUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.REACT_APP_API_URL ||
    '';

  // In production, the URL MUST be configured. The build process should fail if it's missing.
  // This function should not return an empty string, which leads to silent failures.
  if (!configuredUrl && process.env.NODE_ENV === 'production') {
    // This path should not be reachable because next.config.js has a build-time check.
    // As a runtime safeguard, we throw an error to make misconfigurations obvious.
    throw new Error('CRITICAL: NEXT_PUBLIC_API_URL is not defined in a production environment.');
  }

  if (configuredUrl) {
    return trimTrailingSlash(configuredUrl);
  }

  const apiBaseUrl = getApiBaseUrl();

  if (!apiBaseUrl) return undefined;

  return apiBaseUrl.replace(/\/api$/, '');
};