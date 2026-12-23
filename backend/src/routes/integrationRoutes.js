const router = require('express').Router();
const controller = require('../controllers/settingsController');
const validate = require('../middleware/validate');
const { requirePermission } = require('../middleware/permissions');
const { createIntegrationSchema } = require('../validators/settingsValidators');

router.use(requirePermission('settings:manage'));
router.get('/', controller.listIntegrations);
router.post('/', validate(createIntegrationSchema), controller.createIntegration);
router.delete('/:id', controller.deleteIntegration);

module.exports = router;
