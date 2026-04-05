/**
 * Loading states for consistent UI feedback
 */
export const LOADING_STATES = {
  IDLE: 'idle',
  LOADING: 'loading',
  SUCCESS: 'success',
  ERROR: 'error',
  WARNING: 'warning'
};

/**
 * Loading messages for different contexts
 */
export const LOADING_MESSAGES = {
  AUTHENTICATING: 'Authenticating...',
  LOADING_DATA: 'Loading data...',
  SAVING: 'Saving...',
  UPLOADING: 'Uploading...',
  PROCESSING: 'Processing...',
  DELETING: 'Deleting...',
  SENDING: 'Sending...',
  SEARCHING: 'Searching...',
  FETCHING: 'Fetching...',
  UPDATING: 'Updating...',
  CREATING: 'Creating...'
};

/**
 * Error messages for different contexts
 */
export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Network error. Please check your connection.',
  TIMEOUT_ERROR: 'Request timed out. Please try again.',
  AUTHENTICATION_ERROR: 'Authentication failed. Please check your credentials.',
  AUTHORIZATION_ERROR: 'You are not authorized to perform this action.',
  VALIDATION_ERROR: 'Please check your input and try again.',
  NOT_FOUND_ERROR: 'The requested resource was not found.',
  SERVER_ERROR: 'Server error. Please try again later.',
  UPLOAD_ERROR: 'File upload failed. Please try again.',
  FILE_TOO_LARGE: 'File is too large. Maximum size is 10MB.',
  INVALID_FILE_TYPE: 'Invalid file type. Only images and documents are allowed.',
  DUPLICATE_ERROR: 'This item already exists.',
  PERMISSION_DENIED: 'You do not have permission to perform this action.',
  RATE_LIMIT_ERROR: 'Too many requests. Please wait before trying again.',
  UNKNOWN_ERROR: 'An unexpected error occurred. Please try again.'
};

/**
 * Get appropriate error message based on error type
 * @param {Error} error - Error object
 * @returns {string} - User-friendly error message
 */
export const getErrorMessage = (error) => {
  if (!error) {
    return ERROR_MESSAGES.UNKNOWN_ERROR;
  }
  
  // Check for specific error types
  if (error.code === 'ENOTFOUND' || error.status === 404) {
    return ERROR_MESSAGES.NOT_FOUND_ERROR;
  }
  
  if (error.code === 'ECONNREFUSED' || error.code === 'ECONNRESET') {
    return ERROR_MESSAGES.NETWORK_ERROR;
  }
  
  if (error.message && error.message.includes('timeout')) {
    return ERROR_MESSAGES.TIMEOUT_ERROR;
  }
  
  if (error.status === 401 || error.status === 403) {
    return error.status === 401 ? ERROR_MESSAGES.AUTHENTICATION_ERROR : ERROR_MESSAGES.AUTHORIZATION_ERROR;
  }
  
  if (error.status === 400) {
    return ERROR_MESSAGES.VALIDATION_ERROR;
  }
  
  if (error.status === 429) {
    return ERROR_MESSAGES.RATE_LIMIT_ERROR;
  }
  
  // Default to server error
  return ERROR_MESSAGES.SERVER_ERROR;
};

/**
 * Get loading state based on operation
 * @param {string} operation - Type of operation
 * @param {boolean} isLoading - Whether operation is in progress
 * @returns {string} - Loading state
 */
export const getLoadingState = (operation, isLoading) => {
  return isLoading ? LOADING_STATES.LOADING : LOADING_STATES.IDLE;
};

/**
 * Create a consistent API response
 * @param {boolean} success - Whether operation was successful
 * @param {string} message - Response message
 * @param {Object} data - Response data
 * @param {string} state - Loading state
 * @param {Object} error - Error details
 * @returns {Object} - Standardized response
 */
export const createResponse = (success, message, data = null, state = null, error = null) => {
  return {
    success,
    message,
    data,
    state: state || getLoadingState(null, !success),
    error
  };
};

/**
 * Debounce function to prevent rapid successive calls
 * @param {Function} func - Function to debounce
 * @param {number} delay - Delay in milliseconds
 * @returns {Function} - Debounced function
 */
export const debounce = (func, delay) => {
  let timeoutId;
  
  return function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  };
};

/**
 * Throttle function to limit function calls
 * @param {Function} func - Function to throttle
 * @param {number} limit - Time limit in milliseconds
 * @returns {Function} - Throttled function
 */
export const throttle = (func, limit) => {
  let inThrottle;
  
  return function (...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
};
