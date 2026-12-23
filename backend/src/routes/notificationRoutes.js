const router = require('express').Router();
const c = require('../controllers/notificationController');
const validate = require('../middleware/validate');
const v = require('../validators/crmValidators');

// Personal to the signed-in user, so no role permission is needed. Fixed paths are declared before "/:id".
router.get('/', c.list);
router.get('/unread-count', c.count);
router.post('/read-all', c.markAllRead);
router.get('/preferences', c.getPreferences);
router.patch('/preferences', validate(v.notificationPrefs), c.updatePreferences);
router.post('/:id/read', c.markRead);

module.exports = router;
