const router = require('express').Router();
const { receive } = require('../controllers/webhookController');
const { webhookLimiter } = require('../middleware/rateLimiter');

router.post('/:platform/:integrationId', webhookLimiter, receive);

module.exports = router;
