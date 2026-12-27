const { fail } = require('../utils/errors');
const twoFactor = require('../utils/twoFactor');

// Until a temporary password is replaced, and until the second step is set up
// where it is required, the account can only use /api/auth and read its branding.
const requireAccountReady = async (req, res, next) => {
  const isBranding = req.method === 'GET' && `${req.baseUrl}${req.path}` === '/api/branding';
  if (!isBranding) {
    if (req.user.must_change_password) throw fail('PASSWORD_CHANGE_REQUIRED');
    if (await twoFactor.mustSetUp(req.sessionUser)) throw fail('TWO_FACTOR_SETUP_REQUIRED');
  }
  next();
};

module.exports = requireAccountReady;
