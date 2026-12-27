// The second step at sign-in, for the accounts of the platform: a code from an
// app on the phone, or one of the recovery codes given when it was turned on.
const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('crypto');
const { Op } = require('sequelize');
const db = require('../database');
const { env } = require('../config/env');
const Client = require('../models/Client');
const UserTwoFactor = require('../models/UserTwoFactor');
const { derivedKey } = require('./keys');
const logger = require('./logger');
const { base32, matchStep } = require('./totp');

const KEY = derivedKey('two-factor secrets');
const RECOVERY_CODES = 8;

//#region the secret, encrypted for its own user
function seal(secret, userId) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', KEY, iv).setAAD(Buffer.from(String(userId)));
  return Buffer.concat([iv, cipher.update(secret), cipher.final(), cipher.getAuthTag()]).toString('base64');
}

/** Null when ACCESS_TOKEN_SECRET has changed since; the recovery codes still work then. */
function unseal(sealed, userId) {
  const bytes = Buffer.from(sealed, 'base64');
  try {
    const decipher = createDecipheriv('aes-256-gcm', KEY, bytes.subarray(0, 12))
      .setAAD(Buffer.from(String(userId)))
      .setAuthTag(bytes.subarray(-16));
    return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
  } catch {
    logger.warn('two-factor secret cannot be read: was ACCESS_TOKEN_SECRET changed?', { userId });
    return null;
  }
}
//#endregion

const hash = (code) => createHash('sha256').update(code).digest('hex');
const clean = (code) => code.replace(/[\s-]/g, '').toUpperCase();

/** New recovery codes: 80 random bits each, shown once as XXXX-XXXX-XXXX-XXXX. */
function makeRecoveryCodes() {
  const codes = Array.from({ length: RECOVERY_CODES }, () => base32(randomBytes(10)));
  return { shown: codes.map((code) => code.match(/.{4}/g).join('-')), stored: JSON.stringify(codes.map(hash)) };
}

const mayUse = (user) => user.record_client_id === Client.PLATFORM_ID;

const isOn = async (userId) =>
  (await UserTwoFactor.count({ where: { user_id: userId, confirmed_at: { [Op.ne]: null } } })) > 0;

/** For the browser: { enabled, required }, or null for users of schools. */
const twoFactorState = async (user) =>
  mayUse(user) ? { enabled: await isOn(user.id), required: env.TWO_FACTOR_REQUIRED } : null;

const mustSetUp = async (user) => env.TWO_FACTOR_REQUIRED && mayUse(user) && !(await isOn(user.id));

/** A new secret, which counts only after confirm(). Null when it is already on. */
async function begin(user) {
  if (await isOn(user.id)) return null;
  const secret = randomBytes(20);
  await UserTwoFactor.upsert({ user_id: user.id, secret: seal(secret, user.id), last_step: null });
  const text = base32(secret);
  const label = encodeURIComponent(`SOMclass:${user.username}`);
  return { secret: text, uri: `otpauth://totp/${label}?secret=${text}&issuer=SOMclass` };
}

const withRow = (userId, work) =>
  db.transaction(async (transaction) => {
    const row = await UserTwoFactor.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
    return row ? work(row, (values) => row.update(values, { transaction })) : null;
  });

function appStep(row, code) {
  const secret = unseal(row.secret, row.user_id);
  const step = secret && matchStep(secret, code);
  return step && step > (row.last_step ?? 0) ? step : null;
}

/** Turns it on when the code is right. Returns the recovery codes, or null. */
const confirm = (userId, code) =>
  withRow(userId, async (row, update) => {
    const step = row.confirmed_at ? null : appStep(row, clean(code));
    if (!step) return null;
    const { shown, stored } = makeRecoveryCodes();
    await update({ confirmed_at: new Date(), last_step: step, recovery_codes: stored });
    return shown;
  });

/** Uses up a code: "app", "recovery", or null when it is wrong or was used before. */
const useCode = (userId, input) =>
  withRow(userId, async (row, update) => {
    if (!row.confirmed_at) return null;
    const code = clean(input);
    const step = appStep(row, code);
    if (step) {
      await update({ last_step: step });
      return 'app';
    }
    const left = JSON.parse(row.recovery_codes);
    const rest = left.filter((stored) => stored !== hash(code));
    if (rest.length === left.length) return null;
    await update({ recovery_codes: JSON.stringify(rest) });
    return 'recovery';
  });

/** New recovery codes; the old ones stop working. */
const renewRecoveryCodes = async (userId) => {
  const { shown, stored } = makeRecoveryCodes();
  await UserTwoFactor.update({ recovery_codes: stored }, { where: { user_id: userId } });
  return shown;
};

const turnOff = (userId) => UserTwoFactor.destroy({ where: { user_id: userId } });

module.exports = { mayUse, isOn, twoFactorState, mustSetUp, begin, confirm, useCode, renewRecoveryCodes, turnOff };
