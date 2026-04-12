'use client';

import axios from 'axios';
import {
  getApiBaseUrl,
  hasConfiguredApiUrl,
  MISSING_API_CONFIGURATION_MESSAGE,
} from './runtimeConfig';
import {
  clearStoredSession,
  emitAuthExpired,
  getStoredToken,
} from './session';
import { getApiErrorMessage } from './apiUtils';
import { clearStoredWorkspaceSelection } from './workspace';

export const API_ERROR_EVENT = 'trust-education:api-error';

const canUseWindow = () => typeof window !== 'undefined';

const emitApiError = (detail = {}) => {
  if (!canUseWindow()) return;
  window.dispatchEvent(new CustomEvent(API_ERROR_EVENT, { detail }));
};

const createApiConfigurationError = () => {
  const error = new Error(MISSING_API_CONFIGURATION_MESSAGE);
  error.userMessage = MISSING_API_CONFIGURATION_MESSAGE;
  error.status = 0;
  error.code = 'API_CONFIGURATION_MISSING';
  return error;
};

const buildNormalizedError = (error) => {
  const normalizedError = error || new Error('Unknown API error');
  normalizedError.userMessage = getApiErrorMessage(normalizedError);
  normalizedError.status =
    normalizedError?.response?.status || normalizedError?.status || 0;
  return normalizedError;
};

const resolvedBaseUrl = getApiBaseUrl();

export const apiClient = axios.create({
  baseURL: resolvedBaseUrl || undefined,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
  withCredentials: true,
});

apiClient.interceptors.request.use(
  (config) => {
    if (!hasConfiguredApiUrl()) {
      return Promise.reject(createApiConfigurationError());
    }

    config.baseURL = resolvedBaseUrl || config.baseURL || undefined;

    if (!config.skipAuthHandling) {
      const storedToken = getStoredToken();
      const currentAuthorizationHeader =
        config.headers?.Authorization || config.headers?.authorization;
      const defaultAuthorizationHeader =
        apiClient.defaults.headers?.common?.Authorization ||
        apiClient.defaults.headers?.common?.authorization;

      if (!currentAuthorizationHeader && defaultAuthorizationHeader) {
        config.headers = config.headers || {};
        config.headers.Authorization = defaultAuthorizationHeader;
      } else if (storedToken && !currentAuthorizationHeader) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${storedToken}`;
      }
    }

    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
      }
    }

    return config;
  },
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
