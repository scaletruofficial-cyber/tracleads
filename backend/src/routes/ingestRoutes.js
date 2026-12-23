const router = require('express').Router();
const cors = require('cors');
const controller = require('../controllers/ingestController');
const { ingestLimiter } = require('../middleware/rateLimiter');

// Browsers on customer sites call this, so CORS is open here and enforced per workspace
// by the Origin allow-list inside the controller.
router.use(cors({ origin: true, methods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-Tracleads-Key'] }));
router.use(ingestLimiter);

router.get('/snippet.js', controller.serveSnippet);
router.post('/leads', controller.signedLead);
router.post('/form', controller.formLead);

module.exports = router;
