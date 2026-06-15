// Registers the handler for every queue job. Run by the queue facade on
// `startWorkers()`. Each handler is a single async function that processes a
// job payload — the same handler is used for in-process inline execution
// (when the queue is disabled) and for the BullMQ worker.

const queue = require('../index');
const sendEmailHandler = require('./sendEmail.job');
const runAutomationHandler = require('./runAutomation.job');
const sendReminderHandler = require('./sendReminder.job');
const refreshIntelligenceHandler = require('./refreshIntelligence.job');

queue.registerHandler('email.send', sendEmailHandler);
queue.registerHandler('automation.execute', runAutomationHandler);
queue.registerHandler('reminder.dispatch', sendReminderHandler);
queue.registerHandler('intelligence.refresh', refreshIntelligenceHandler);

module.exports = {};
