const express = require('express');
const router = express.Router();
const followUpController = require('../controllers/followUp.controller');
const { protect } = require('../middleware/AuthMiddleware');

// Apply authentication middleware
router.use(protect);

// GET /api/follow-ups - Get all follow-ups for tenant
router.get('/', followUpController.getFollowUps);

// POST /api/follow-ups - Create new follow-up
router.post('/', followUpController.createFollowUp);

// PUT /api/follow-ups/:id - Update follow-up
router.put('/:id', followUpController.updateFollowUp);

// DELETE /api/follow-ups/:id - Delete follow-up
router.delete('/:id', followUpController.deleteFollowUp);

module.exports = router;
