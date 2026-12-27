const { Op } = require('sequelize');
const db = require('../database');
const User = require('../models/User');
const { audit } = require('./audit');
const { fail } = require('./errors');
const { knownDevice, rememberDevice } = require('./loginDevices');
const { verifyPassword } = require('./passwordPolicy');
const { findSessionUser, startSession } = require('./sessionHelpers');
const twoFactor = require('./twoFactor');

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;

const isLocked = (counter) => Boolean(counter?.locked_until && counter.locked_until > new Date());

/**
 * Counts a failure in one statement, so parallel guesses are all counted. True
 * when this one locked it. `counter` is a User or a UserDevice.
 */
async function recordFailure(counter) {
  const now = new Date();
  await db.query(
    `UPDATE ${counter.constructor.getTableName()}
        SET failed_logins = IF(last_failed_login_at > :windowStart, failed_logins + 1, 1),
            last_failed_login_at = :now
      WHERE id = :id`,
    { replacements: { id: counter.id, now, windowStart: new Date(now - WINDOW_MS) } }
  );
  await counter.reload();
  if (counter.failed_logins < MAX_FAILURES) return false;
  // Of parallel guesses that all reached the limit, only one locks the account
  const [locked] = await counter.constructor.update(
    { failed_logins: 0, locked_until: new Date(Date.now() + WINDOW_MS) },
    { where: { id: counter.id, failed_logins: { [Op.gte]: MAX_FAILURES } } }
  );
  return locked === 1;
}

/**
 * Checks a password, and the second step when the account has one, and starts
 * a session. `where` is null when the school code or identifier cannot match
 * anyone; that costs the same time as a wrong one.
 *
 * Failures count against the browser when the user has signed in with it
 * before, and against the account otherwise. So guessing from elsewhere locks
 * only the browsers nobody knows: the owner still gets in with their own.
 */
async function signIn(req, res, { where, password, code, identifier, schoolId, failure }) {
  const found = where ? await User.findOne({ where }) : null;
  const device = found && (await knownDevice(req, found.id));
  const counter = device ?? found;
  const about = { entity: 'user', entityId: found?.id, userId: found?.id ?? null, schoolId };

  const reject = async (reason, answer = failure) => {
    await audit(req, { ...about, action: 'auth.login.failure', newValue: { identifier: identifier.slice(0, 60), reason } });
    throw fail(answer);
  };
  const assertUnlocked = async () => {
    if (isLocked(counter)) await reject('locked', 'ACCOUNT_LOCKED');
  };
  const rejectGuess = async (reason, answer) => {
    if (counter && (await recordFailure(counter))) {
      await audit(req, { ...about, action: 'auth.lockout', newValue: { own_device: Boolean(device) } });
      await reject(reason, 'ACCOUNT_LOCKED');
    }
    await reject(reason, answer);
  };

  await assertUnlocked();
  if (!(await verifyPassword(password, found?.password))) await rejectGuess(found ? 'password' : 'unknown');

  // Read again: parallel guesses may have locked it meanwhile.
  await counter.reload();
  await assertUnlocked();
  const user = await findSessionUser({ id: found.id });
  // Only someone with the right password learns these two.
  if (user.ClientUser?.status !== 'active') await reject('school suspended', 'SCHOOL_SUSPENDED');
  if (!user.active) await reject('inactive', 'ACCOUNT_INACTIVE');

  let second;
  if (await twoFactor.isOn(user.id)) {
    // The browser asks for the code and sends everything again.
    if (!code) return res.json({ two_factor_required: true });
    second = await twoFactor.useCode(user.id, code);
    if (!second) await rejectGuess('code', 'CODE_INCORRECT');
    await counter.reload();
    await assertUnlocked();
  }

  // A good sign-in with an own browser says nothing about guesses from elsewhere.
  const cleared = device ? {} : { failed_logins: 0, last_failed_login_at: null, locked_until: null };
  await User.update({ ...cleared, last_login_at: new Date() }, { where: { id: user.id } });
  await rememberDevice(req, res, user.id);
  await audit(req, { ...about, action: 'auth.login.success', ...(second && { newValue: { second_step: second } }) });
  return startSession(req, res, user);
}

module.exports = { signIn };
