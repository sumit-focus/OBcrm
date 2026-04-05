const rateLimit = require('express-rate-limit');

/**
 * Create rate limiter for preventing duplicate/spam requests
 * @param {Object} options - Configuration options
 * @returns {Function} - Express middleware
 */
const createRateLimiter = (options = {}) => {
  const {
    windowMs = 60 * 1000, // 1 minute
    max: 100, // Max 100 requests per minute
    message = 'Too many requests. Please try again later.',
    skipSuccessfulRequests = false,
    keyGenerator = (req) => req.ip || req.user?.id || 'anonymous'
  } = options;
  
  return rateLimit({
    windowMs,
    max,
    message,
    skipSuccessfulRequests,
    keyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      // Custom response for rate limit exceeded
      res.status(429).json({
        success: false,
        message: 'Rate limit exceeded. Please slow down.',
        retryAfter: windowMs,
        limit: max,
        windowMs
      });
    }
  });
};

/**
 * Create stricter rate limiter for sensitive operations
 */
const createStrictRateLimiter = (options = {}) => {
  const {
    windowMs = 60 * 1000, // 1 minute
    max = 10, // Only 10 requests per minute for sensitive ops
    message = 'Too many sensitive operations. Please try again later.',
    skipSuccessfulRequests = false
  } = options;
  
  return rateLimit({
    windowMs,
    max,
    message,
    skipSuccessfulRequests,
    keyGenerator: (req) => `${req.ip}:${req.user?.id || 'anonymous'}:sensitive`
  });
};

/**
 * Rate limiters for different operations
 */
const rateLimiters = {
  // General API requests
  general: createRateLimiter({
    windowMs: 60 * 1000,
    max: 200
  }),
  
  // Authentication requests
  auth: createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5 // Only 5 login attempts per 15 minutes
  }),
  
  // File upload operations
  fileUpload: createRateLimiter({
    windowMs: 60 * 1000,
    max: 20 // Only 20 file uploads per minute
  }),
  
  // Sensitive operations (password changes, deletions, etc.)
  sensitive: createStrictRateLimiter({
    windowMs: 60 * 1000,
    max: 5
  }),
  
  // Bulk operations
  bulk: createRateLimiter({
    windowMs: 5 * 60 * 1000, // 5 minutes
    max: 50 // Only 50 bulk operations per 5 minutes
  })
};

/**
 * Middleware to track request patterns and detect anomalies
 */
const anomalyDetector = {
  requestCounts: new Map(),
  
  track: (req) => {
    const key = req.ip || 'unknown';
    const count = this.requestCounts.get(key) || 0;
    this.requestCounts.set(key, count + 1);
    
    // Clean old entries (older than 1 hour)
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    for (const [ip, data] of this.requestCounts.entries()) {
      if (data.timestamp < oneHourAgo) {
        this.requestCounts.delete(ip);
      }
    }
    
    // Update timestamp
    this.requestCounts.set(key, {
      count: count + 1,
      timestamp: Date.now()
    });
    
    return this.requestCounts.get(key);
  },
  
  isAnomalous: (req) => {
    const key = req.ip || 'unknown';
    const data = this.requestCounts.get(key);
    
    if (!data) {
      return false;
    }
    
    const count = data.count || 0;
    const timeWindow = Date.now() - data.timestamp;
    
    // Flag as anomalous if more than 100 requests in 5 minutes
    if (count > 100 && timeWindow < 5 * 60 * 1000) {
      return true;
    }
    
    return false;
  },
  
  getStats: () => {
    const stats = {
      totalIPs: this.requestCounts.size,
      totalRequests: 0,
      anomalousIPs: []
    };
    
    for (const [ip, data] of this.requestCounts.entries()) {
      stats.totalRequests += data.count || 0;
      
      if (data.count > 100) {
        stats.anomalousIPs.push({
          ip,
          count: data.count,
          timeWindow: Math.round((Date.now() - data.timestamp) / (60 * 1000))
        });
      }
    }
    
    return stats;
  }
};

module.exports = {
  createRateLimiter,
  createStrictRateLimiter,
  rateLimiters,
  anomalyDetector
};
