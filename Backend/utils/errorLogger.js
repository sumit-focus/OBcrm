const fs = require('fs').promises;
const path = require('path');

/**
 * Error logging utility for comprehensive error tracking
 */
class ErrorLogger {
  constructor(logDir = './logs') {
    this.logDir = logDir;
    this.errorLogFile = path.join(logDir, 'errors.json');
    this.performanceLogFile = path.join(logDir, 'performance.json');
    this.securityLogFile = path.join(logDir, 'security.json');
    this.ensureLogDirectory();
  }

  /**
   * Ensure log directory exists
   */
  ensureLogDirectory() {
    try {
      if (!fs.existsSync(this.logDir)) {
        fs.mkdirSync(this.logDir, { recursive: true });
      }
    } catch (error) {
      console.error('Failed to create log directory:', error);
    }
  }

  /**
   * Log error with full context
   * @param {Error} error - Error object
   * @param {Object} context - Additional context information
   */
  logError(error, context = {}) {
    const errorEntry = {
      timestamp: new Date().toISOString(),
      level: 'ERROR',
      message: error.message,
      stack: error.stack,
      code: error.code,
      status: error.status,
      method: context.method,
      url: context.url,
      userId: context.userId,
      companyId: context.companyId,
      userAgent: context.userAgent,
      ip: context.ip,
      requestId: context.requestId,
      tags: context.tags || [],
      metadata: context.metadata || {}
    };

    this.writeToLog(this.errorLogFile, errorEntry);
  }

  /**
   * Log performance metrics
   * @param {Object} metrics - Performance data
   */
  logPerformance(metrics) {
    const performanceEntry = {
      timestamp: new Date().toISOString(),
      level: 'PERFORMANCE',
      ...metrics
    };

    this.writeToLog(this.performanceLogFile, performanceEntry);
  }

  /**
   * Log security events
   * @param {Object} securityEvent - Security event data
   */
  logSecurity(securityEvent) {
    const securityEntry = {
      timestamp: new Date().toISOString(),
      level: 'SECURITY',
      ...securityEvent
    };

    this.writeToLog(this.securityLogFile, securityEntry);
  }

  /**
   * Write entry to log file
   * @param {string} logFile - Path to log file
   * @param {Object} entry - Log entry object
   */
  async writeToLog(logFile, entry) {
    try {
      let logs = [];
      
      // Read existing logs if file exists
      if (fs.existsSync(logFile)) {
        const data = await fs.readFile(logFile, 'utf8');
        logs = JSON.parse(data || '[]');
      }
      
      // Add new entry
      logs.push(entry);
      
      // Keep only last 1000 entries to prevent file from growing too large
      if (logs.length > 1000) {
        logs = logs.slice(-1000);
      }
      
      // Write back to file
      await fs.writeFile(logFile, JSON.stringify(logs, null, 2));
    } catch (error) {
      console.error('Failed to write to log file:', error);
    }
  }

  /**
   * Get error statistics
   * @param {number} hours - Time period in hours
   * @returns {Object} - Error statistics
   */
  async getErrorStats(hours = 24) {
    try {
      if (!fs.existsSync(this.errorLogFile)) {
        return { total: 0, byType: {}, byHour: {}, critical: 0 };
      }

      const data = await fs.readFile(this.errorLogFile, 'utf8');
      const logs = JSON.parse(data || '[]');
      
      const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
      const recentLogs = logs.filter((log) => new Date(log.timestamp) >= cutoffTime);
      
      const stats = {
        total: recentLogs.length,
        byType: {},
        byHour: {},
        critical: 0
      };
      
      // Group by error type
      recentLogs.forEach((log) => {
        const type = log.code || 'UNKNOWN';
        stats.byType[type] = (stats.byType[type] || 0) + 1;
        
        if (log.status >= 500) {
          stats.critical++;
        }
        
        // Group by hour
        const hour = new Date(log.timestamp).getHours();
        stats.byHour[hour] = (stats.byHour[hour] || 0) + 1;
      });
      
      return stats;
    } catch (error) {
      console.error('Failed to get error stats:', error);
      return { total: 0, byType: {}, byHour: {}, critical: 0 };
    }
  }

  /**
   * Get performance metrics
   * @param {number} hours - Time period in hours
   * @returns {Object} - Performance statistics
   */
  async getPerformanceStats(hours = 24) {
    try {
      if (!fs.existsSync(this.performanceLogFile)) {
        return { avgResponseTime: 0, slowQueries: [], requests: 0 };
      }

      const data = await fs.readFile(this.performanceLogFile, 'utf8');
      const logs = JSON.parse(data || '[]');
      
      const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
      const recentLogs = logs.filter((log) => new Date(log.timestamp) >= cutoffTime);
      
      if (recentLogs.length === 0) {
        return { avgResponseTime: 0, slowQueries: [], requests: 0 };
      }
      
      const responseTimes = recentLogs
        .filter((log) => log.responseTime)
        .map((log) => log.responseTime);
      
      const avgResponseTime = responseTimes.length > 0 
        ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
        : 0;
      
      const slowQueries = recentLogs
        .filter((log) => log.responseTime && log.responseTime > 1000)
        .sort((a, b) => b.responseTime - a.responseTime)
        .slice(0, 10);
      
      return {
        avgResponseTime,
        slowQueries,
        totalRequests: recentLogs.length
      };
    } catch (error) {
      console.error('Failed to get performance stats:', error);
      return { avgResponseTime: 0, slowQueries: [], requests: 0 };
    }
  }

  /**
   * Clear old logs
   * @param {number} days - Keep logs for specified days
   */
  async clearOldLogs(days = 7) {
    try {
      const cutoffTime = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      
      for (const logFile of [this.errorLogFile, this.performanceLogFile, this.securityLogFile]) {
        if (fs.existsSync(logFile)) {
          const data = await fs.readFile(logFile, 'utf8');
          const logs = JSON.parse(data || '[]');
          
          const filteredLogs = logs.filter((log) => new Date(log.timestamp) >= cutoffTime);
          await fs.writeFile(logFile, JSON.stringify(filteredLogs, null, 2));
        }
      }
    } catch (error) {
      console.error('Failed to clear old logs:', error);
    }
  }
}

module.exports = ErrorLogger;
