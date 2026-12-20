const { Op } = require('sequelize');
const db = require('../database');
const User = require('../models/User');
const { audit } = require('./audit');
const { fail } = require('./errors');
const { verifyPassword } = require('./passwordPolicy');
const { findSessionUser, startSession } = require('./sessionHelpers');

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;

const isLocked = (user) => Boolean(user?.locked_until && user.locked_until > new Date());

/** Counts a failure in one statement, so parallel guesses are all counted. True when this one locked the account. */
async function recordFailure(user) {
  const now = new Date();
  await db.query(
    `UPDATE Users
        SET failed_logins = IF(last_failed_login_at > :windowStart, failed_logins + 1, 1),
            last_failed_login_at = :now
      WHERE id = :id`,
    { replacements: { id: user.id, now, windowStart: new Date(now - WINDOW_MS) } }
  );
  await user.reload({ include: [] });
  if (user.failed_logins < MAX_FAILURES) return false;
  // Of parallel guesses that all reached the limit, only one locks the account
  const [locked] = await User.update(
    { failed_logins: 0, locked_until: new Date(Date.now() + WINDOW_MS) },
    { where: { id: user.id, failed_logins: { [Op.gte]: MAX_FAILURES } } }
  );
  return locked === 1;
}

/**
 * Checks a password and starts a session. `where` is null when the school code
 * or identifier cannot match anyone; that costs the same time as a wrong one.
 */
async function signIn(req, res, { where, password, identifier, schoolId, failure }) {
  const found = where ? await User.findOne({ where }) : null;
  const about = { entity: 'user', entityId: found?.id, userId: found?.id ?? null, schoolId };
  const reject = async (reason, code = failure) => {
    await audit(req, { ...about, action: 'auth.login.failure', newValue: { identifier: identifier.slice(0, 60), reason } });
    throw fail(code);
  };

  if (isLocked(found)) await reject('locked', 'ACCOUNT_LOCKED');

  if (!(await verifyPassword(password, found?.password))) {
    if (found && (await recordFailure(found))) {
      await audit(req, { ...about, action: 'auth.lockout' });
      await reject('password', 'ACCOUNT_LOCKED');
    }
    await reject(found ? 'password' : 'unknown');
  }

  // Read again: parallel guesses may have locked the account meanwhile.
  const user = await findSessionUser({ id: found.id });
  if (isLocked(user)) await reject('locked', 'ACCOUNT_LOCKED');
  // Only someone with the right password learns these two.
  if (user.ClientUser?.status !== 'active') await reject('school suspended', 'SCHOOL_SUSPENDED');
  if (!user.active) await reject('inactive', 'ACCOUNT_INACTIVE');

  await User.update(
    { failed_logins: 0, last_failed_login_at: null, locked_until: null, last_login_at: new Date() },
    { where: { id: user.id } }
  );
  await audit(req, { ...about, action: 'auth.login.success' });
  return startSession(req, res, user);
}

module.exports = { signIn };
