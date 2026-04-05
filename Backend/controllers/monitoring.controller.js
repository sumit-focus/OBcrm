const logger = require('../utils/logger');

/**
 * Get error monitoring statistics
 * GET /api/monitoring/errors
 */
exports.getErrorStats = async (req, res) => {
  try {
    const stats = logger.getErrorStats();
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get error stats',
      error: error.message
    });
  }
};

/**
 * Get recent errors
 * GET /api/monitoring/errors/recent
 */
exports.getRecentErrors = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const errors = logger.getRecentErrors(parseInt(limit));
    res.json({
      success: true,
      data: { errors }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get recent errors',
      error: error.message
    });
  }
};

/**
 * Clear error logs
 * DELETE /api/monitoring/errors
 */
exports.clearErrorLogs = async (req, res) => {
  try {
    const cleared = logger.clearErrorLogs();
    res.json({
      success: true,
      message: cleared ? 'Error logs cleared successfully' : 'No error logs to clear'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to clear error logs',
      error: error.message
    });
  }
};
