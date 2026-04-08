exports.testLeadCreation = async (req, res) => {
  try {
    console.log('[TEST] Raw request body:', JSON.stringify(req.body, null, 2));
    console.log('[TEST] Request headers:', JSON.stringify(req.headers, null, 2));
    console.log('[TEST] Company ID:', req.companyId);
    console.log('[TEST] User ID:', req.userId);
    
    return sendSuccess(res, 200, 'Test endpoint working', {
      body: req.body,
      companyId: req.companyId,
      userId: req.userId
    });
  } catch (error) {
    console.log('[TEST] Error:', error);
    return sendError(res, 500, 'Test endpoint failed', error.message);
  }
};
