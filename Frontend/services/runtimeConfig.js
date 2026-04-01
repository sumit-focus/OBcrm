'use client';

const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api';

export const MISSING_API_CONFIGURATION_MESSAGE =
  'CRITICAL: NEXT_PUBLIC_API_URL is not defined or is a placeholder in a production environment.';

const trimTrailingSlash = (value = '') =>
  String(value).replace(/\/+$/, '');

const looksLikePlaceholderBackendUrl = (value = '') =>
  /YOUR_BACKEND_SERVICE|your-backend-project|example\.com/i.test(String(value || ''));

export const getApiBaseUrl = () => {
  const configuredUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.REACT_APP_API_URL ||
    '';

  let baseUrlToProcess = configuredUrl;

  // If no URL is configured, use the default local API URL in development.
  // In production, this should be caught by the build-time check in next.config.js.
  if (!baseUrlToProcess && process.env.NODE_ENV !== 'production') {
    baseUrlToProcess = DEFAULT_LOCAL_API_URL;
  }

  // CRITICAL: In production, if the URL is still empty or a placeholder, throw an error.
  // This acts as a runtime safeguard even if build-time checks are bypassed.
  if (
    process.env.NODE_ENV === 'production' &&
    (!baseUrlToProcess || looksLikePlaceholderBackendUrl(baseUrlToProcess))
  ) {
    throw new Error(MISSING_API_CONFIGURATION_MESSAGE);
  }

  if (!baseUrlToProcess) {
    return undefined; // Should ideally not be reached in production due to the check above.
  }

  const trimmedBaseUrl = trimTrailingSlash(baseUrlToProcess);
  // The baseURL should be the full API path provided in the environment variable.
  // Frontend calls will be relative to this base (e.g., apiClient.post('/auth/login')).
  // The request path seems to include /api, so we strip it from the base URL
  // to avoid duplication (e.g., /api/api/auth).
  return trimmedBaseUrl.replace(/\/api\/?$/, '');
};

export const hasConfiguredApiUrl = () => {
  const configuredUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.REACT_APP_API_URL ||
    '';
  return !!configuredUrl && !looksLikePlaceholderBackendUrl(configuredUrl);
};