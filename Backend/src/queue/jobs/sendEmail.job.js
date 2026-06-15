// `email.send` job. Delegates to EmailService (which itself routes to the
// configured provider — SMTP / SendGrid / Postmark / json). Errors propagate
// to BullMQ's retry layer.

const EmailService = require('../../../utils/EmailService');

module.exports = async (data = {}) => {
  // The email service exposes a low-level dispatch path used by every higher-level
  // helper (sendInvoice, sendInvite, etc.). We funnel everything through `dispatch`
  // so the job doesn't need to know about the dozen specialised methods.
  return EmailService.dispatch(data);
};
