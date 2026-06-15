// `reminder.dispatch` job. The reminder service composes the audience for an
// upcoming follow-up and hands the actual send off to the email queue. Keeping
// the dispatch as a queued job lets us spread the load and retry per-recipient.

module.exports = async (data = {}) => {
  let dispatcher = null;
  try {
    // eslint-disable-next-line global-require
    dispatcher = require('../../../services/followUpReminder.service');
  } catch (error) {
    return { skipped: true, reason: 'reminder_service_missing' };
  }
  if (typeof dispatcher.dispatchReminderJob !== 'function') {
    // Backwards compatibility: older versions of the service expose dispatch under a
    // different name. Fall through silently so we don't blow up the queue.
    return { skipped: true, reason: 'reminder_dispatcher_missing' };
  }
  return dispatcher.dispatchReminderJob(data);
};
