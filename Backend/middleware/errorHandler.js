const logger = require('../utils/logger');
const tracer = require('../utils/tracer');

const errorHandler = (err, req, res, next) => {
  const requestId = tracer.requestId;

  // Log error with context
  logger.error('Request error', {
    message: err.message,
    stack: err.stack,
    requestId,
    method: req.method,
    url: req.url,
    userId: req.userId,
    companyId: req.companyId,
    statusCode: res.statusCode
  });

  // Validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: Object.values(err.errors).map((e) => e.message),
      requestId
    });
  }

  // Cast errors (MongoDB ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID format',
      requestId
    });
  }

  // Custom app errors
  if (err.isOperational) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message,
      requestId
    });
  }

  // Default server error
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    requestId
  });
};

module.exports = errorHandler;

