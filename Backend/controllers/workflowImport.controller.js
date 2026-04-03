const { sendSuccess, sendError } = require('../utils/responseHandler');
const { processWorkflowImport } = require('../services/workflowImport.service');

const parseBoolean = (value) => ['true', '1', 'yes', 'on'].includes(String(value || '').toLowerCase());

exports.importWorkflowUpdates = async (req, res) => {
  try {
    if (!req.file?.buffer) {
      return sendError(res, 400, 'A spreadsheet file is required');
    }

    const manualMapping =
      typeof req.body.mapping === 'string' && req.body.mapping.trim()
        ? JSON.parse(req.body.mapping)
        : req.body.mapping || null;

    const result = await processWorkflowImport({
      companyId: req.companyId,
      actor: {
        userId: req.user._id,
        userName: req.user.name,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
      buffer: req.file.buffer,
      filename: req.file.originalname,
      applyChanges: parseBoolean(req.body.apply),
      manualMapping,
    });

    return sendSuccess(
      res,
      200,
      parseBoolean(req.body.apply)
        ? 'Workflow import applied successfully'
        : 'Workflow import preview generated successfully',
      result
    );
  } catch (error) {
    return sendError(res, 400, 'Failed to process workflow import', error.message);
  }
};
