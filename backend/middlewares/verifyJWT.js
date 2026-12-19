const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { fail } = require('../utils/errors');
const { findSessionUser, permissionsOf, canHoldSession } = require('../utils/sessionHelpers');
const { SUPER_ADMIN } = require('../utils/accessHelpers');

/**
 * Identifies the caller. The token only says who it is; role, permissions and
 * status are read on every request, so a change by an admin applies at once.
 * The school comes from the user's row, never from the request.
 */
const verifyJWT = async (req, res, next) => {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw fail('UNAUTHENTICATED');

  let claims;
  try {
    claims = jwt.verify(token, env.ACCESS_TOKEN_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw fail('UNAUTHENTICATED');
  }

  const user = await findSessionUser({ id: claims.sub });
  if (!canHoldSession(user)) throw fail('UNAUTHENTICATED');

  req.sessionUser = user;
  req.user = {
    id: user.id,
    role_id: user.role_id,
    role_key: user.roles?.key ?? null,
    permissions: permissionsOf(user),
    must_change_password: user.must_change_password,
  };
  req.tenant = {
    clientId: user.record_client_id,
    school: user.ClientUser,
    isSuperAdmin: user.roles?.key === SUPER_ADMIN,
  };
  next();
};

module.exports = verifyJWT;
