// `intelligence.refresh` job. Recomputes lead intelligence (scoring, tags,
// recommendations) for a single lead. Useful to offload the AI calls from the
// request thread — the controller enqueues, the worker processes.

module.exports = async (data = {}) => {
  let service = null;
  try {
    // eslint-disable-next-line global-require
    service = require('../../../services/leadIntelligence.service');
  } catch (error) {
    return { skipped: true, reason: 'intelligence_service_missing' };
  }
  if (typeof service.refreshLeadIntelligence !== 'function') {
    return { skipped: true, reason: 'intelligence_method_missing' };
  }
  return service.refreshLeadIntelligence(data);
};
