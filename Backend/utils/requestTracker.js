const { v4: uuidv4 } = require('uuid');

/**
 * Request ID tracking middleware
 * Adds unique ID to each request for tracing
 */
const requestIdTracker = () => {
  return (req, res, next) => {
    // Generate unique request ID
    const requestId = uuidv4();
    
    // Add request ID to request object
    req.requestId = requestId;
    
    // Add request ID to response headers
    res.setHeader('X-Request-ID', requestId);
    res.setHeader('X-Trace-ID', requestId);
    
    // Log request start
    req.startTime = Date.now();
    
    // Override res.json to include request ID
    const originalJson = res.json;
    res.json = (data) => {
      const responseData = {
        ...data,
        requestId,
        timestamp: new Date().toISOString(),
        duration: Date.now() - (req.startTime || Date.now())
      };
      
      return originalJson.call(res, responseData);
    };
    
    next();
  };
};

/**
 * Request context middleware
 * Captures request context for better debugging
 */
const requestContext = () => {
  return (req, res, next) => {
    // Capture request context
    req.context = {
      id: req.requestId,
      method: req.method,
      url: req.originalUrl,
      path: req.path,
      query: req.query,
      headers: req.headers,
      userAgent: req.get('User-Agent'),
      ip: req.ip || req.connection.remoteAddress,
      timestamp: new Date().toISOString(),
      userId: req.user?.id || null,
      companyId: req.companyId || null,
      userRole: req.user?.role || null
    };
    
    next();
  };
};

/**
 * Request logging middleware
 */
const requestLogger = (options = {}) => {
  const {
    logLevel = 'info',
    excludePaths = ['/health', '/api/health'],
    maxLogSize = 1000
  } = options;
  
  return (req, res, next) => {
    // Skip logging for specified paths
    if (excludePaths.some((path) => req.path.includes(path))) {
      return next();
    }
    
    // Only log if we have context
    if (!req.context) {
      return next();
    }
    
    const logEntry = {
      requestId: req.context.id,
      method: req.context.method,
      url: req.context.url,
      path: req.context.path,
      query: req.context.query,
      ip: req.context.ip,
      userAgent: req.context.userAgent,
      userId: req.context.userId,
      companyId: req.context.companyId,
      userRole: req.context.userRole,
      timestamp: req.context.timestamp,
      responseTime: Date.now() - (req.startTime || Date.now()),
      statusCode: res.statusCode,
      level: req.statusCode >= 400 ? 'ERROR' : req.statusCode >= 300 ? 'WARNING' : logLevel
    };
    
    // Log to console (in production, this would go to a proper logging service)
    console.log(`[REQUEST] ${JSON.stringify(logEntry)}`);
    
    next();
  };
};

/**
 * Performance monitoring middleware
 */
const performanceMonitor = () => {
  return (req, res, next) => {
    const startTime = Date.now();
    
    // Override res.end to capture performance metrics
    const originalEnd = res.end;
    res.end = (...args) => {
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // Log slow requests
      if (duration > 1000) {
        console.warn(`[SLOW REQUEST] ${req.context?.id || 'unknown'} took ${duration}ms - ${req.method} ${req.originalUrl}`);
      }
      
      // Add performance header
      res.setHeader('X-Response-Time', duration.toString());
      res.setHeader('X-Process-Time', duration.toString());
      
      return originalEnd.apply(res, args);
    };
    
    next();
  };
};

/**
 * Generate correlation ID for distributed systems
 */
const generateCorrelationId = () => {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substr(2, 5);
  return `${timestamp}-${random}`;
};

/**
 * Correlation ID middleware
 */
const correlationTracker = () => {
  return (req, res, next) => {
    const correlationId = generateCorrelationId();
    
    req.correlationId = correlationId;
    res.setHeader('X-Correlation-ID', correlationId);
    
    next();
  };
};

module.exports = {
  requestIdTracker,
  requestContext,
  requestLogger,
  performanceMonitor,
  generateCorrelationId,
  correlationTracker
};
