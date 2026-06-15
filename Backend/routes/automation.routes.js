const express = require('express');
const router = express.Router();
const automationController = require('../controllers/automation.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

router.use(protect);

// GET /api/automations - Get all automation rules
router.get('/', requirePermission('automations', 'view'), automationController.getAutomations);

// POST /api/automations - Create new automation rule
router.post('/', requirePermission('automations', 'manage'), automationController.createAutomation);

// PUT /api/automations/:id - Update automation rule
router.put('/:id', requirePermission('automations', 'manage'), automationController.updateAutomation);

// DELETE /api/automations/:id - Delete automation rule
router.delete('/:id', requirePermission('automations', 'manage'), automationController.deleteAutomation);

// POST /api/automations/execute - Execute automation rules
router.post('/execute', requirePermission('automations', 'manage'), automationController.executeAutomation);

module.exports = router;
