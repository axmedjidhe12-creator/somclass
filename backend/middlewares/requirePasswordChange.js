const { fail } = require('../utils/errors');

// Until a temporary password is replaced, the account can only use /api/auth
// (change password, log out) and read its branding.
const requirePasswordChange = (req, res, next) => {
  const isBranding = req.method === 'GET' && `${req.baseUrl}${req.path}` === '/api/branding';
  if (req.user.must_change_password && !isBranding) throw fail('PASSWORD_CHANGE_REQUIRED');
  next();
};

module.exports = requirePasswordChange;
