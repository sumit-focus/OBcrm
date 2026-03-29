'use client';

import axios from 'axios';
import { getApiBaseUrl } from './runtimeConfig';
import { hasConfiguredApiUrl } from './runtimeConfig';
import { MISSING_API_CONFIGURATION_MESSAGE } from './runtimeConfig';
import {
  clearStoredSession,
  emitAuthExpired,
} from './session';
import { getApiErrorMessage } from './apiUtils';
import { clearStoredWorkspaceSelection } from './workspace';

export const API_ERROR_EVENT = 'trust-education:api-error';

const canUseWindow = () => typeof window !== 'undefined';

const emitApiError = (detail = {}) => {
  if (!canUseWindow()) {
    return;
  }

  window.dispatchEvent(new CustomEvent(API_ERROR_EVENT, { detail }));
};

const createApiConfigurationError = () => {
  const error = new Error(MISSING_API_CONFIGURATION_MESSAGE);
  error.userMessage = MISSING_API_CONFIGURATION_MESSAGE;
  error.status = 0;
  error.code = 'API_CONFIGURATION_MISSING';
  return error;
};

const attachRequestConfig = (config) => {
  const nextConfig = { ...config };
  const apiBaseUrl = getApiBaseUrl();

  if (
    canUseWindow() &&
    process.env.NODE_ENV === 'production' &&
    !hasConfiguredApiUrl()
  ) {
    throw createApiConfigurationError();
  }

  if (apiBaseUrl) {
    nextConfig.baseURL = apiBaseUrl;
  } else {
    delete nextConfig.baseURL;
  }
  nextConfig.withCredentials = true;
  nextConfig.headers = nextConfig.headers || {};

  if (typeof FormData !== 'undefined' && nextConfig.data instanceof FormData) {
    delete nextConfig.headers['Content-Type'];
  }

  return nextConfig;
};

const buildNormalizedError = (error) => {
  const normalizedError = error;
  normalizedError.userMessage = getApiErrorMessage(error);
  normalizedError.status = error?.response?.status || error?.status || 0;
  return normalizedError;
};

export const apiClient = axios.create({
  baseURL: getApiBaseUrl() || undefined,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
  withCredentials: true,
});

apiClient.interceptors.request.use(
  (config) => attachRequestConfig(config),
  (error) => Promise.reject(buildNormalizedError(error))
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const normalizedError = buildNormalizedError(error);
    const originalRequest = normalizedError?.config || {};
    const status = normalizedError?.response?.status;

    if (status === 401 && !originalRequest.skipAuthHandling) {
      clearStoredSession();
      clearStoredWorkspaceSelection();
      emitAuthExpired({
        reason:
          normalizedError?.response?.data?.message || 'Your session has expired.',
      });
    }

    if (!originalRequest.skipGlobalErrorEvent) {
      emitApiError({
        status: normalizedError.status,
        message: normalizedError.userMessage,
        url: originalRequest?.url || '',
        method: originalRequest?.method || 'get',
      });
    }

    return Promise.reject(normalizedError);
  }
);

export default apiClient;
