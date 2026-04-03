const express = require('express');
const portalController = require('../controllers/portal.controller');
const { protect, requirePermission } = require('../middleware/AuthMiddleware');
const { protectPortal } = require('../middleware/PortalAuthMiddleware');

const router = express.Router();

router.post('/student/login', portalController.studentLogin);
router.post('/agent/login', portalController.agentLogin);

router.use('/students/:id/access', protect, requirePermission('students', 'edit'));
router.post('/students/:id/access', portalController.createStudentPortalAccess);

router.use('/agents/:id/access', protect, requirePermission('users', 'edit'));
router.post('/agents/:id/access', portalController.createAgentPortalAccess);

router.get('/student/me', protectPortal('student'), portalController.getStudentPortalProfile);
router.get('/agent/me', protectPortal('agent'), portalController.getAgentPortalProfile);
router.post('/agent/leads', protectPortal('agent'), portalController.createAgentLeadReferral);

module.exports = router;
