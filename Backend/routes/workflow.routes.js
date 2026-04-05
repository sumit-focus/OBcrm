const express = require('express');
const router = express.Router();
const workflowController = require('../controllers/workflow.controller');
const { protect } = require('../middleware/AuthMiddleware');

// Apply authentication middleware
router.use(protect);

// GET /api/workflow-stages - Get all workflow stages
router.get('/', workflowController.getWorkflowStages);

// GET /api/workflow-stages/default - Get default workflow stages
router.get('/default', workflowController.getDefaultStages);

// POST /api/workflow-stages - Create new workflow stage
router.post('/', workflowController.createWorkflowStage);

// PUT /api/workflow-stages/:id - Update workflow stage
router.put('/:id', workflowController.updateWorkflowStage);

// DELETE /api/workflow-stages/:id - Delete workflow stage
router.delete('/:id', workflowController.deleteWorkflowStage);

// PUT /api/workflow-stages/reorder - Reorder workflow stages
router.put('/reorder', workflowController.reorderStages);

// POST /api/workflow-stages/apply-rules - Apply workflow rules
router.post('/apply-rules', workflowController.applyWorkflowRules);

module.exports = router;
