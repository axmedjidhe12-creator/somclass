const { Op } = require('sequelize');
const User = require('../models/User');
const { audit } = require('./audit');
const { fail } = require('./errors');
const { forgetDevices } = require('./loginDevices');
const { hashPassword, temporaryPassword } = require('./passwordPolicy');
const { revokeUserSessions } = require('./sessionHelpers');

/** Throws when another user of the school already has this username or phone. */
async function assertIdentityFree(schoolId, { username, phone }, exceptId = 0) {
  const taken = async (where) =>
    (await User.count({ where: { ...where, record_client_id: schoolId, id: { [Op.ne]: exceptId } } })) > 0;
  if (username && (await taken({ username }))) throw fail('USERNAME_TAKEN');
  if (phone && (await taken({ phone }))) throw fail('PHONE_TAKEN');
}

/** Gives the user a new temporary password, returned once and never stored. */
async function resetPassword(req, user) {
  const password = temporaryPassword();
  await user.update({
    password: await hashPassword(password),
    must_change_password: true,
    failed_logins: 0,
    locked_until: null,
  });
  await revokeUserSessions(user.id);
  await forgetDevices(user.id);
  await audit(req, {
    action: 'auth.password.reset',
    entity: 'user',
    entityId: user.id,
    schoolId: user.record_client_id,
  });
  return password;
}

module.exports = { assertIdentityFree, resetPassword };
