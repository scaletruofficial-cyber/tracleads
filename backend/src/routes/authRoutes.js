const router = require('express').Router();
const controller = require('../controllers/authController');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const v = require('../validators/authValidators');

// Public
router.post('/register', authLimiter, validate(v.registerSchema), controller.register);
router.post('/login', authLimiter, validate(v.loginSchema), controller.login);
router.post('/refresh', authLimiter, validate(v.refreshSchema), controller.refresh);
router.post('/verify-email', authLimiter, validate(v.tokenSchema), controller.verifyEmail);
router.post('/forgot-password', authLimiter, validate(v.forgotPasswordSchema), controller.forgotPassword);
router.post('/reset-password', authLimiter, validate(v.resetPasswordSchema), controller.resetPassword);
router.post('/accept-invite', authLimiter, validate(v.acceptInviteSchema), controller.acceptInvite);

// Authenticated
router.post('/logout', auth, controller.logout);
router.post('/logout-all', auth, controller.logoutAll);
router.post('/resend-verification', auth, authLimiter, controller.resendVerification);
router.post('/change-password', auth, authLimiter, validate(v.changePasswordSchema), controller.changePassword);
router.get('/me', auth, controller.me);

module.exports = router;
