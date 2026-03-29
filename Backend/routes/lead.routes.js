const express = require('express');
const router = express.Router();
const leadController = require('../controllers/lead.controller');



// Assuming your multi-tenant middleware is exported from this path
// based on MULTITENANT_COMPLETE_SUMMARY.md
const { extractTenant } = require('../middleware/tenant');
const followUpController = require('../controllers/followUp.controller');

router.use(extractTenant);

router.post('/', leadController.createLead);
router.get('/ai-insights', leadController.getAiInsights);
router.put('/:id', leadController.updateLead);
router.patch('/:leadId/followups/:followUpId/complete', extractTenant, followUpController.completeFollowUp);

module.exports = router;
