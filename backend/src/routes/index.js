const router = require('express').Router();
const auth = require('../middleware/auth');
const subscriptionGate = require('../middleware/subscriptionGate');

// Authenticated + workspace must be active; writes also need a live trial or subscription.
const tenant = [auth, subscriptionGate];

router.use('/auth', require('./authRoutes'));
router.use('/webhooks', require('./webhookRoutes'));
router.use('/admin', auth, require('./adminRoutes'));

router.use('/settings', auth, require('./settingsRoutes'));
router.use('/audit-logs', auth, require('./auditRoutes'));
router.use('/integrations', ...tenant, require('./integrationRoutes'));
router.use('/team', ...tenant, require('./teamRoutes'));
router.use('/reports', ...tenant, require('./reportRoutes'));
router.get('/dashboard', ...tenant, require('../controllers/dashboardController').dashboard);
router.use('/notifications', auth, require('./notificationRoutes')); // personal read state stays usable on an expired trial
router.use(['/leads', '/contacts', '/companies', '/deals', '/tasks', '/activities', '/calendar'], ...tenant);
router.use(require('./crmRoutes')); // declares its own /leads, /contacts, ... prefixes

module.exports = router;
