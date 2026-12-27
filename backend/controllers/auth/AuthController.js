const express = require('express');
const Client = require('../../models/Client');
const verifyJWT = require('../../middlewares/verifyJWT');
const { limitFailures, requireCsrfHeader } = require('../../middlewares/authLimits');
const { audit } = require('../../utils/audit');
const { fail } = require('../../utils/errors');
const { signIn } = require('../../utils/loginHelpers');
const { assertStrongPassword, hashPassword, verifyPassword } = require('../../utils/passwordPolicy');
const {
  describeSession,
  sendSession,
  rotateSession,
  endSession,
  findCookieSession,
  revokeUserSessions,
  resolveTenant,
  ownTenant,
} = require('../../utils/sessionHelpers');
const { z, fields, parse, normalizePhone } = require('../../utils/validate');

const { PLATFORM_ID } = Client;
const route = express.Router();

const credentials = { identifier: fields.text(), password: z.string('REQUIRED').min(1, 'REQUIRED').max(200, 'LOGIN_FAILED') };

route.post('/login', limitFailures(), async (req, res) => {
  const { schoolCode, identifier, password } = parse(z.object({ schoolCode: fields.text(), ...credentials }), req.body);
  const school = await Client.findOne({ where: { code: schoolCode } });
  const phone = normalizePhone(identifier, school?.country_code);

  return signIn(req, res, {
    where: school && { record_client_id: school.id, ...(phone ? { phone } : { username: identifier }) },
    password,
    identifier,
    schoolId: school?.id ?? PLATFORM_ID,
    failure: 'LOGIN_FAILED',
  });
});

route.post('/platform/login', limitFailures(), (req, res) => {
  // Without a code the answer says that one is needed, if the account has it.
  const { identifier, password, code } = parse(z.object({ ...credentials, code: z.string().trim().max(30).optional() }), req.body);
  const phone = normalizePhone(identifier);

  return signIn(req, res, {
    where: { record_client_id: PLATFORM_ID, ...(phone ? { phone } : { username: identifier }) },
    password,
    code,
    identifier,
    schoolId: PLATFORM_ID,
    failure: 'PLATFORM_LOGIN_FAILED',
  });
});

route.post('/refresh', limitFailures(), requireCsrfHeader, async (req, res) => {
  const session = await rotateSession(req);
  if (!session) throw fail('UNAUTHENTICATED');
  // After a reload a Super Admin stays in the school they entered. If it is
  // gone, they are back on the platform: the browser follows `entered_school`.
  req.tenant = (await resolveTenant(req, session.user)) ?? ownTenant(session.user);
  return sendSession(req, res, session.user, session.token);
});

route.post('/logout', requireCsrfHeader, async (req, res) => {
  await endSession(req, res);
  return res.json({ message: 'Signed out' });
});

route.use('/two-factor', require('./TwoFactorController'));

route.get('/me', verifyJWT, async (req, res) => res.json(await describeSession(req, req.sessionUser)));

route.post('/change-password', limitFailures(), verifyJWT, async (req, res) => {
  const { currentPassword, newPassword } = parse(
    z.object({ currentPassword: z.string('REQUIRED'), newPassword: z.string('REQUIRED') }),
    req.body
  );
  const user = req.sessionUser;
  if (!(await verifyPassword(currentPassword, user.password))) throw fail('PASSWORD_INCORRECT');
  if (newPassword === currentPassword) throw fail('PASSWORD_UNCHANGED');
  assertStrongPassword(newPassword, req.user.role_key);

  await user.update({ password: await hashPassword(newPassword), must_change_password: false });

  const current = await findCookieSession(req);
  await revokeUserSessions(user.id, { exceptFamily: current?.user_id === user.id ? current.family_id : undefined });
  await audit(req, { action: 'auth.password.change', entity: 'user', entityId: user.id });
  return res.json(await describeSession(req, user));
});

module.exports = route;
