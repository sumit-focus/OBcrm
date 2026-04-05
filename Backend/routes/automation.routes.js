const express = require('express');
const router = express.Router();
const automationController = require('../controllers/automation.controller');
const { protect } = require('../middleware/AuthMiddleware');

// Apply authentication middleware
router.use(protect);

// GET /api/automations - Get all automation rules
router.get('/', automationController.getAutomations);

// POST /api/automations - Create new automation rule
router.post('/', automationController.createAutomation);

// PUT /api/automations/:id - Update automation rule
router.put('/:id', automationController.updateAutomation);

// DELETE /api/automations/:id - Delete automation rule
router.delete('/:id', automationController.deleteAutomation);

// POST /api/automations/execute - Execute automation rules
router.post('/execute', automationController.executeAutomation);

module.exports = router;
