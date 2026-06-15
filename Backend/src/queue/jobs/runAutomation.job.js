// `automation.execute` job. Picks up an automation rule plus its trigger payload
// and applies the configured actions. The actual side-effect routines live in
// services/automation.execution.service.js (created when actions are wired); the
// job is intentionally thin so it can be backpressured behind Redis.

module.exports = async (data = {}) => {
  let executor = null;
  try {
    // eslint-disable-next-line global-require
    executor = require('../../../services/automation.execution.service');
  } catch (error) {
    // Service not present yet — degrade gracefully and log.
    return { skipped: true, reason: 'automation_executor_missing' };
  }
  if (typeof executor.runAutomation !== 'function') {
    return { skipped: true, reason: 'automation_executor_invalid' };
  }
  return executor.runAutomation(data);
};
