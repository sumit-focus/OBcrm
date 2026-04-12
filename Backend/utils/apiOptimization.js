const requestCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Generate cache key for requests
 * @param {string} url - Request URL
 * @param {Object} params - Request parameters
 * @param {string} user - User ID for cache isolation
 * @returns {string} - Cache key
 */
const generateCacheKey = (url, params, user) => {
  const paramString = JSON.stringify(params || {});
  const userString = user || 'anonymous';
  return `${url}:${paramString}:${userString}`;
};

/**
 * Check if cached response exists and is valid
 * @param {string} cacheKey - Cache key
 * @returns {Object|null} - Cached response or null
 */
const getCachedResponse = (cacheKey) => {
  const cached = requestCache.get(cacheKey);
  
  if (!cached) {
    return null;
  }
  
  const now = Date.now();
  if (now - cached.timestamp > CACHE_TTL) {
    requestCache.delete(cacheKey);
    return null;
  }
  
  return cached.data;
};

/**
 * Store response in cache
 * @param {string} cacheKey - Cache key
 * @param {Object} data - Response data to cache
 */
const setCachedResponse = (cacheKey, data) => {
  requestCache.set(cacheKey, {
    data,
    timestamp: Date.now()
  });
};

/**
 * Clear cache for a specific user or all users
 * @param {string} user - User ID (optional)
 */
const clearCache = (user = null) => {
  if (user) {
    // Clear cache for specific user
    for (const [key] of requestCache.keys()) {
      if (key.includes(`:${user}:`)) {
        requestCache.delete(key);
      }
    }
  } else {
    // Clear all cache
    requestCache.clear();
  }
};

/**
 * Get cache statistics
 * @returns {Object} - Cache statistics
 */
const getCacheStats = () => {
  const stats = {
    totalEntries: requestCache.size,
    cacheHits: 0,
    cacheMisses: 0
  };
  
  for (const [key, value] of requestCache.entries()) {
    const now = Date.now();
    if (now - value.timestamp <= CACHE_TTL) {
      stats.cacheHits++;
    } else {
      stats.cacheMisses++;
    }
  }
  
  return stats;
};

/**
 * Middleware to cache GET requests
 */
const cacheMiddleware = (options = {}) => {
  const {
    ttl = CACHE_TTL,
    keyGenerator = generateCacheKey,
    excludePaths = ['/health', '/api/health']
  } = options;
  
  return (req, res, next) => {
    // Only cache GET requests
    if (req.method !== 'GET') {
      return next();
    }
    
    // Skip caching for specified paths
    if (excludePaths.some((path) => req.path.includes(path))) {
      return next();
    }
    
    const cacheKey = keyGenerator(req.originalUrl, req.query, req.user?.id);
    const cachedResponse = getCachedResponse(cacheKey);
    
    if (cachedResponse) {
      console.log(`Cache hit: ${cacheKey}`);
      return res.json(cachedResponse);
    }
    
    console.log(`Cache miss: ${cacheKey}`);
    
    // Continue to next middleware and cache the response
    const originalJson = res.json;
    res.json = (data) => {
      // Cache the response
      setCachedResponse(cacheKey, data);
      
      // Call original json method
      return originalJson.call(res, data);
    };
    
    next();
  };
};

/**
 * Prevent duplicate requests with deduplication
 */
const pendingRequests = new Map();

const deduplicationMiddleware = () => {
  return (req, res, next) => {
    const requestKey = `${req.method}:${req.originalUrl}:${JSON.stringify(req.query)}`;
    
    // Check if same request is already pending
    if (pendingRequests.has(requestKey)) {
      return res.status(429).json({
        success: false,
        message: 'Duplicate request already in progress',
        retryAfter: 1000 // Suggest retry after 1 second
      });
    }
    
    // Mark request as pending
    pendingRequests.set(requestKey, {
      timestamp: Date.now()
    });
    
    // Clean up old pending requests (older than 30 seconds)
    const now = Date.now();
    for (const [key, value] of pendingRequests.entries()) {
      if (now - value.timestamp > 30000) {
        pendingRequests.delete(key);
      }
    }
    
    // Clean up after response
    const originalEnd = res.end;
    res.end = (...args) => {
      pendingRequests.delete(requestKey);
      return originalEnd.apply(res, args);
    };
    
    next();
  };
};

/**
 * Optimize API response headers
 */
const optimizeHeaders = (req, res, next) => {
  // Set caching headers
  res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
  res.set('ETag', `"${Date.now()}"`);
  
  // Set compression headers
  res.set('Content-Encoding', 'gzip');
  res.set('Vary', 'Accept-Encoding');
  
  // Set security headers
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('X-XSS-Protection', '1; mode=block');
  
  next();
};

/**
 * Batch multiple similar requests
 */
const batchProcessor = {
  pending: new Map(),
  
  add: (key, request) => {
    if (!this.pending.has(key)) {
      this.pending.set(key, []);
    }
    this.pending.get(key).push(request);
  },
  
  process: async (key, processor) => {
    const requests = this.pending.get(key) || [];
    this.pending.delete(key);
    
    if (requests.length === 0) {
      return null;
    }
    
    try {
      const results = await Promise.all(requests.map((req) => processor(req)));
      return results;
    } catch (error) {
      console.error('Batch processing error:', error);
      throw error;
    }
  }
};

module.exports = {
  generateCacheKey,
  getCachedResponse,
  setCachedResponse,
  clearCache,
  getCacheStats,
  cacheMiddleware,
  deduplicationMiddleware,
  optimizeHeaders,
  batchProcessor,
  CACHE_TTL
};
