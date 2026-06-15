const express = require('express');
const router = express.Router({ mergeParams: true });
const ctrl = require('../controllers/visaRisk.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

router.use(protect);

router.get('/', requirePermission('visa', 'view'), ctrl.getRiskAssessment);

module.exports = router;
