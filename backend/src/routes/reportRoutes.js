const router = require('express').Router();
const controller = require('../controllers/reportsController');
const { requirePermission } = require('../middleware/permissions');

router.use(requirePermission('reports:read'));
router.get('/summary', controller.summary);
router.get('/export/:resource', controller.exportCsv);

module.exports = router;
