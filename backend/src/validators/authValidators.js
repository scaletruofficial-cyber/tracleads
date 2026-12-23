const { z } = require('zod');

const email = z.string().trim().toLowerCase().email().max(254);

// bcrypt only considers the first 72 bytes, so longer passwords are rejected rather than silently truncated.
const newPassword = z.string().min(10, 'Password must be at least 10 characters').max(72, 'Password must be at most 72 characters');

const token = z.string().min(10).max(200);

module.exports = {
  registerSchema: z.object({
    workspaceName: z.string().trim().min(2).max(100),
    name: z.string().trim().min(2).max(100),
    email,
    password: newPassword,
  }),
  loginSchema: z.object({ email, password: z.string().min(1).max(128) }),
  refreshSchema: z.object({ refreshToken: z.string().min(10).max(300) }),
  tokenSchema: z.object({ token }),
  forgotPasswordSchema: z.object({ email }),
  resetPasswordSchema: z.object({ token, password: newPassword }),
  changePasswordSchema: z.object({ currentPassword: z.string().min(1).max(128), newPassword }),
  acceptInviteSchema: z.object({ token, name: z.string().trim().min(2).max(100), password: newPassword }),
};
