const { fail } = require('../utils/errors');

/** Lets the request through if the user holds any of the permissions. */
const verifyRoles = (permissions) => {
  // Caught when the server starts, not when someone opens the page.
  if (!Array.isArray(permissions) || !permissions.length) throw new Error('verifyRoles needs at least one permission');

  const guard = (req, res, next) => {
    if (!permissions.some((permission) => req.user?.permissions.includes(permission))) throw fail('FORBIDDEN');
    next();
  };
  guard.permissions = permissions;
  return guard;
};

/** Declares that any signed-in user may call the route, about their own data. */
const anyUser = (req, res, next) => next();
anyUser.permissions = [];

module.exports = verifyRoles;
module.exports.anyUser = anyUser;
