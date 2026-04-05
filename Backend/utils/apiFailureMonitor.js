/**
 * API failure monitoring and logging
 */
class ApiFailureMonitor {
  constructor() {
    this.failures = new Map();
    this.failureThresholds = {
      critical: 10,  // 10 failures in 5 minutes
      warning: 5,    // 5 failures in 5 minutes
      info: 2        // 2 failures in 5 minutes
    };
    this.timeWindow = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Record API failure
   * @param {string} endpoint - API endpoint
   * @param {string} method - HTTP method
   * @param {number} statusCode - HTTP status code
   * @param {string} error - Error message
   * @param {Object} context - Request context
   */
  recordFailure(endpoint, method, statusCode, error, context = {}) {
    const key = `${endpoint}:${method}`;
    const now = Date.now();
    
    // Get existing failures
    const existing = this.failures.get(key) || [];
    
    // Add new failure
    const failure = {
      timestamp: now,
      statusCode,
      error,
      context,
      requestId: context.requestId,
      userId: context.userId,
      companyId: context.companyId
    };
    
    existing.push(failure);
    
    // Clean old failures outside time window
    const recentFailures = existing.filter(f => now - f.timestamp < this.timeWindow);
    this.failures.set(key, recentFailures);
    
    // Check if threshold exceeded
    this.checkThresholds(key, recentFailures);
  }

  /**
   * Check if failure thresholds are exceeded
   * @param {string} key - Endpoint:method key
   * @param {Array} failures - Recent failures
   */
  checkThresholds(key, failures) {
    const failureCount = failures.length;
    
    if (failureCount >= this.failureThresholds.critical) {
      this.triggerAlert('CRITICAL', key, failures);
    } else if (failureCount >= this.failureThresholds.warning) {
      this.triggerAlert('WARNING', key, failures);
    } else if (failureCount >= this.failureThresholds.info) {
      this.triggerAlert('INFO', key, failures);
    }
  }

  /**
   * Trigger alert based on threshold
   * @param {string} level - Alert level
   * @param {string} key - Endpoint:method key
   * @param {Array} failures - Failure details
   */
  triggerAlert(level, key, failures) {
    const [endpoint, method] = key.split(':');
    const latestFailure = failures[failures.length - 1];
    
    const alertData = {
      level,
      endpoint,
      method,
      failureCount: failures.length,
      timeWindow: this.timeWindow / (60 * 1000), // in minutes
      latestFailure,
      failures: failures.slice(-5), // Last 5 failures
      timestamp: new Date().toISOString()
    };
    
    // Log alert (in production, this would send to monitoring service)
    console.error(`[API FAILURE ALERT] ${level}: ${JSON.stringify(alertData, null, 2)}`);
    
    // Here you would trigger email alerts, Slack notifications, etc.
    this.notifyAdministrators(alertData);
  }

  /**
   * Notify administrators (placeholder for actual implementation)
   * @param {Object} alertData - Alert data
   */
  notifyAdministrators(alertData) {
    // In a real implementation, this would:
    // - Send email alerts
    // - Send Slack notifications
    // - Create incident in monitoring system
    // - Trigger PagerDuty for critical alerts
    
    console.log('Administrator notification triggered:', alertData);
  }

  /**
   * Get failure statistics
   * @param {number} hours - Time period in hours
   * @returns {Object} - Failure statistics
   */
  getFailureStats(hours = 24) {
    const cutoffTime = Date.now() - (hours * 60 * 60 * 1000);
    const stats = {
      totalFailures: 0,
      failuresByEndpoint: {},
      failuresByHour: {},
      criticalIncidents: 0
    };
    
    for (const [key, failures] of this.failures.entries()) {
      const recentFailures = failures.filter(f => f.timestamp >= cutoffTime);
      stats.totalFailures += recentFailures.length;
      
      const [endpoint, method] = key.split(':');
      const endpointKey = `${endpoint} ${method}`;
      stats.failuresByEndpoint[endpointKey] = recentFailures.length;
      
      recentFailures.forEach(failure => {
        const hour = new Date(failure.timestamp).getHours();
        stats.failuresByHour[hour] = (stats.failuresByHour[hour] || 0) + 1;
        
        if (failure.statusCode >= 500) {
          stats.criticalIncidents++;
        }
      });
    }
    
    return stats;
  }

  /**
   * Get failure rate for endpoint
   * @param {string} endpoint - API endpoint
   * @param {string} method - HTTP method
   * @returns {number} - Failure rate (failures per minute)
   */
  getFailureRate(endpoint, method) {
    const key = `${endpoint}:${method}`;
    const failures = this.failures.get(key) || [];
    
    if (failures.length === 0) {
      return 0;
    }
    
    const timeSpan = (Date.now() - failures[0].timestamp) / (60 * 1000); // in minutes
    return (failures.length / timeSpan).toFixed(2);
  }

  /**
   * Clear old failure records
   * @param {number} hours - Keep records for specified hours
   */
  clearOldRecords(hours = 24) {
    const cutoffTime = Date.now() - (hours * 60 * 60 * 1000);
    
    for (const [key, failures] of this.failures.entries()) {
      const recentFailures = failures.filter(f => f.timestamp >= cutoffTime);
      if (recentFailures.length === 0) {
        this.failures.delete(key);
      } else {
        this.failures.set(key, recentFailures);
      }
    }
  }

  /**
   * Get health status based on failure rates
   * @returns {Object} - Overall health status
   */
  getHealthStatus() {
    const stats = this.getFailureStats(1); // Last hour
    const totalRequests = 100; // This would come from actual request tracking
    
    const failureRate = totalRequests > 0 ? (stats.totalFailures / totalRequests) * 100 : 0;
    
    let status = 'HEALTHY';
    if (failureRate > 10) {
      status = 'CRITICAL';
    } else if (failureRate > 5) {
      status = 'WARNING';
    } else if (failureRate > 1) {
      status = 'DEGRADED';
    }
    
    return {
      status,
      failureRate,
      totalFailures: stats.totalFailures,
      criticalIncidents: stats.criticalIncidents,
      uptime: totalRequests > 0 ? ((totalRequests - stats.totalFailures) / totalRequests) * 100 : 100
    };
  }
}

module.exports = ApiFailureMonitor;
