const express = require('express');
const router = express.Router({ mergeParams: true });
const ctrl = require('../controllers/visaExport.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');

router.use(protect);

router.get('/pdf', requirePermission('visa', 'view'), ctrl.exportPDF);
router.get('/excel', requirePermission('visa', 'view'), ctrl.exportExcel);

module.exports = router;
