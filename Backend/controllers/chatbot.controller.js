const { sendSuccess, sendError } = require('../utils/responseHandler');
const { getTenantChatbotResponse } = require('../services/tenantChatbot.service');

exports.queryTenantChatbot = async (req, res) => {
  try {
    const companyId = req.body.companyId || req.query.companyId;
    const message = String(req.body.message || '').trim();

    if (!companyId) {
      return sendError(res, 400, 'companyId is required');
    }

    if (!message) {
      return sendError(res, 400, 'message is required');
    }

    const response = await getTenantChatbotResponse({
      companyId,
      message,
      leadProfile: req.body.leadProfile || {},
    });

    return sendSuccess(res, 200, 'Tenant chatbot response generated successfully', response);
  } catch (error) {
    return sendError(res, 400, 'Failed to generate chatbot response', error.message);
  }
};
