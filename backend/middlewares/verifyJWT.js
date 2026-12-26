const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { fail, notFound } = require('../utils/errors');
const { findSessionUser, permissionsIn, canHoldSession, resolveTenant } = require('../utils/sessionHelpers');

/**
 * Identifies the caller. The token only says who it is; role, permissions and
 * status are read on every request, so a change by an admin applies at once.
 * The school comes from the user's row, never from the request, except for a
 * Super Admin, who may enter any school (resolveTenant).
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

  const tenant = await resolveTenant(req, user);
  if (!tenant) throw notFound();

  req.sessionUser = user;
  req.user = {
    id: user.id,
    role_id: user.role_id,
    role_key: user.roles?.key ?? null,
    permissions: permissionsIn(user, tenant),
    must_change_password: user.must_change_password,
  };
  req.tenant = tenant;
  next();
};

module.exports = verifyJWT;
