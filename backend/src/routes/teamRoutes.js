const router = require('express').Router();
const controller = require('../controllers/teamController');
const validate = require('../middleware/validate');
const { requirePermission: can } = require('../middleware/permissions');
const { inviteSchema, updateMemberSchema } = require('../validators/teamValidators');

router.get('/', can('team:read'), controller.list);
router.get('/invites', can('team:read'), controller.listInvites);
router.post('/invites', can('team:manage'), validate(inviteSchema), controller.invite);
router.post('/invites/:id/link', can('team:manage'), controller.inviteLink);
router.delete('/invites/:id', can('team:manage'), controller.cancelInvite);
router.patch('/members/:id', can('team:manage'), validate(updateMemberSchema), controller.updateMember);

module.exports = router;
