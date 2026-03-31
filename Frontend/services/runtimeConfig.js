'use client';

const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api';

const trimTrailingSlash = (value = '') =>
  String(value).replace(/\/+$/, '');

export const getApiBaseUrl = () => {
  const configuredUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.REACT_APP_API_URL ||
    '';

  if (configuredUrl) {
    return trimTrailingSlash(configuredUrl);
  }

  if (process.env.NODE_ENV !== 'production') {
    return DEFAULT_LOCAL_API_URL;
  }

  return '';
};

export const getSocketBaseUrl = () => {
  const apiBaseUrl = getApiBaseUrl();

  if (!apiBaseUrl) return undefined;

  return apiBaseUrl.replace(/\/api$/, '');
};