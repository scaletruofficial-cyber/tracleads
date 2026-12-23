const AppError = require('../utils/AppError');
const { PERMISSIONS } = require('../constants/permissions');

// Static role check. Must run after the auth middleware.
const requirePermission = (permission) => (req, res, next) => {
  if (PERMISSIONS[permission].includes(req.auth.role)) return next();
  next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
};

module.exports = { requirePermission };
