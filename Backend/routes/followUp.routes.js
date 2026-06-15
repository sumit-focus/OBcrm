const express = require('express');
const router = express.Router();
const followUpController = require('../controllers/followUp.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

router.use(protect);

// GET /api/follow-ups - Get follow-ups visible to current user
router.get('/', requirePermission('followups', 'view'), followUpController.getFollowUps);

// POST /api/follow-ups - Create new follow-up
router.post('/', requirePermission('followups', 'create'), followUpController.createFollowUp);

// PUT /api/follow-ups/:id - Update follow-up
router.put('/:id', requirePermission('followups', 'edit'), followUpController.updateFollowUp);

// DELETE /api/follow-ups/:id - Delete follow-up
router.delete('/:id', requirePermission('followups', 'delete'), followUpController.deleteFollowUp);

module.exports = router;
