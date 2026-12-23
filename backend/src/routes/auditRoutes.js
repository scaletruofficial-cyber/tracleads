const router = require('express').Router();
const controller = require('../controllers/settingsController');
const { requirePermission } = require('../middleware/permissions');

router.get('/', requirePermission('audit:read'), controller.listAuditLogs);

module.exports = router;
