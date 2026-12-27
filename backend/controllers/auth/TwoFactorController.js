// The second step at sign-in, managed by its owner. Only /api/auth is open to an
// account that still has to set it up.
const express = require('express');
const verifyJWT = require('../../middlewares/verifyJWT');
const { limitFailures } = require('../../middlewares/authLimits');
const { audit } = require('../../utils/audit');
const { fail } = require('../../utils/errors');
const { verifyPassword } = require('../../utils/passwordPolicy');
const { describeSession, findCookieSession, revokeUserSessions } = require('../../utils/sessionHelpers');
const twoFactor = require('../../utils/twoFactor');
const { z, fields, parse } = require('../../utils/validate');

const route = express.Router();
route.use(limitFailures(), verifyJWT, (req, res, next) => {
  if (!twoFactor.mayUse(req.sessionUser)) throw fail('FORBIDDEN');
  if (req.user.must_change_password) throw fail('PASSWORD_CHANGE_REQUIRED');
  next();
});

// A session left open on a desk is not enough to change any of this.
const password = z.string('REQUIRED').min(1, 'REQUIRED').max(200, 'PASSWORD_INCORRECT');
const code = fields.text(30);

async function assertPassword(req, given) {
  if (!(await verifyPassword(given, req.sessionUser.password))) throw fail('PASSWORD_INCORRECT');
}

async function assertBoth(req) {
  const input = parse(z.object({ password, code }), req.body);
  await assertPassword(req, input.password);
  if (!(await twoFactor.useCode(req.user.id, input.code))) throw fail('CODE_INCORRECT');
}

const note = (req, action) => audit(req, { action, entity: 'user', entityId: req.user.id });

route.post('/setup', async (req, res) => {
  await assertPassword(req, parse(z.object({ password }), req.body).password);
  const setup = await twoFactor.begin(req.sessionUser);
  if (!setup) throw fail('TWO_FACTOR_IS_ON');
  return res.json(setup);
});

route.post('/confirm', async (req, res) => {
  const recoveryCodes = await twoFactor.confirm(req.user.id, parse(z.object({ code }), req.body).code);
  if (!recoveryCodes) throw fail('CODE_INCORRECT');
  // Whoever signed in elsewhere with the password alone is out.
  const current = await findCookieSession(req);
  await revokeUserSessions(req.user.id, {
    exceptFamily: current?.user_id === req.user.id ? current.family_id : undefined,
  });
  await note(req, 'auth.two_factor.on');
  const { user } = await describeSession(req, req.sessionUser);
  return res.json({ user, recovery_codes: recoveryCodes });
});

route.post('/recovery-codes', async (req, res) => {
  await assertBoth(req);
  const recoveryCodes = await twoFactor.renewRecoveryCodes(req.user.id);
  await note(req, 'auth.two_factor.codes');
  return res.json({ recovery_codes: recoveryCodes });
});

/** Also the way to a new phone: turn it off, and on again with the new one. */
route.post('/off', async (req, res) => {
  await assertBoth(req);
  await twoFactor.turnOff(req.user.id);
  await note(req, 'auth.two_factor.off');
  const { user } = await describeSession(req, req.sessionUser);
  return res.json({ user });
});

module.exports = route;
