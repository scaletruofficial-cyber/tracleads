const router = require('express').Router();
const controller = require('../controllers/settingsController');
const validate = require('../middleware/validate');
const { requirePermission } = require('../middleware/permissions');
const { updateSettingsSchema } = require('../validators/settingsValidators');

router.use(requirePermission('settings:manage'));
router.get('/', controller.get);
router.patch('/', validate(updateSettingsSchema), controller.update);
router.post('/ingest/regenerate', controller.regenerateIngest);
router.delete('/ingest', controller.revokeIngest);

module.exports = router;
