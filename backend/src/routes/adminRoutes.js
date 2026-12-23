const router = require('express').Router();
const controller = require('../controllers/adminController');
const { requirePermission } = require('../middleware/permissions');

router.use(requirePermission('platform:admin'));
router.get('/security-events', controller.securityEvents);
router.get('/security-summary', controller.securitySummary);
router.get('/workspaces', controller.listWorkspaces);
router.patch('/workspaces/:id', controller.updateWorkspace);

module.exports = router;
