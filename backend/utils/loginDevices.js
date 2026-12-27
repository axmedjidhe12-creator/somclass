const { randomBytes, createHash } = require('crypto');
const { Op } = require('sequelize');
const { env } = require('../config/env');
const UserDevice = require('../models/UserDevice');

const COOKIE = 'somclass_device';
const KEEP_MS = 180 * 86_400_000;

const hashOf = (token) => createHash('sha256').update(token).digest('hex');
const tokenOf = (req) => {
  const token = req.cookies?.[COOKIE];
  return /^[\w-]{43}$/.test(token) ? token : null;
};

/** This browser, if the user has signed in with it before; otherwise null. */
const knownDevice = (req, userId) => {
  const token = tokenOf(req);
  return token
    ? UserDevice.findOne({
        where: { user_id: userId, token_hash: hashOf(token), last_used_at: { [Op.gt]: new Date(Date.now() - KEEP_MS) } },
      })
    : null;
};

/** After a full sign-in: this browser is the user's own from now on. */
async function rememberDevice(req, res, userId) {
  const token = tokenOf(req) ?? randomBytes(32).toString('base64url');
  await UserDevice.destroy({ where: { user_id: userId, last_used_at: { [Op.lte]: new Date(Date.now() - KEEP_MS) } } });
  await UserDevice.upsert({
    user_id: userId,
    token_hash: hashOf(token),
    failed_logins: 0,
    last_failed_login_at: null,
    locked_until: null,
    last_used_at: new Date(),
  });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
    path: '/api/auth',
    maxAge: KEEP_MS,
  });
}

const forgetDevices = (userId) => UserDevice.destroy({ where: { user_id: userId } });

module.exports = { knownDevice, rememberDevice, forgetDevices };
