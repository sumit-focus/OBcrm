const express = require('express');
const controller = require('../controllers/task.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', requirePermission('tasks', 'view'), controller.getTasks);
router.post('/', requirePermission('tasks', 'create'), controller.createTask);
router.patch('/:id', requirePermission('tasks', 'edit'), controller.updateTask);

module.exports = router;
