const { randomInt } = require('crypto');
const bcrypt = require('bcrypt');
const { fail } = require('./errors');

const BCRYPT_COST = 12;
const ADMIN_ROLES = ['super_admin', 'school_admin'];
const COMMON = [
  'password', 'password1', 'password123', 'password1234', 'admin123', 'admin1234', 'admin12345',
  'administrator', '12345678', '123456789', '1234567890', '123456789012', 'qwerty123',
  'qwertyuiop', 'somclass', 'somclass123', 'somclass1234',
];

const minLengthFor = (roleKey) => (ADMIN_ROLES.includes(roleKey) ? 12 : 8);

function assertStrongPassword(password, roleKey) {
  if (typeof password !== 'string' || password.length < minLengthFor(roleKey)) throw fail('PASSWORD_TOO_SHORT');
  // bcrypt ignores everything after 72 bytes
  if (Buffer.byteLength(password) > 72) throw fail('PASSWORD_TOO_LONG');
  if (COMMON.includes(password.toLowerCase())) throw fail('PASSWORD_TOO_COMMON');
}

// Without characters people confuse when reading a password aloud (0/o, 1/l/i).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const randomGroup = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

/** e.g. "k7mq-2wpa-9hrt". Shown to the admin once; the user must replace it. */
const temporaryPassword = () => [randomGroup(), randomGroup(), randomGroup()].join('-');

const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

// Compared against when the account does not exist, so that an unknown
// username takes as long to reject as a wrong password.
let decoy;
async function verifyPassword(password, hash) {
  decoy ??= hashPassword('no account has this password');
  const matches = await bcrypt.compare(String(password ?? ''), hash || (await decoy));
  return Boolean(hash) && matches;
}

module.exports = { assertStrongPassword, hashPassword, verifyPassword, temporaryPassword, minLengthFor };
