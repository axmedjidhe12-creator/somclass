const bcrypt = require('bcrypt');
const { invalid } = require('./errors');

const BCRYPT_COST = 12;
const ADMIN_ROLES = ['super_admin', 'school_admin'];
const COMMON = [
  'password', 'password1', 'password123', 'password1234', 'admin123', 'admin1234', 'admin12345',
  'administrator', '12345678', '123456789', '1234567890', '123456789012', 'qwerty123',
  'qwertyuiop', 'somclass', 'somclass123', 'somclass1234',
];

const minLengthFor = (roleKey) => (ADMIN_ROLES.includes(roleKey) ? 12 : 8);

function assertStrongPassword(password, roleKey) {
  const min = minLengthFor(roleKey);
  if (typeof password !== 'string' || password.length < min) {
    throw invalid(`Password must be at least ${min} characters.`);
  }
  // bcrypt ignores everything after 72 bytes
  if (Buffer.byteLength(password) > 72) throw invalid('Password is too long.');
  if (COMMON.includes(password.toLowerCase())) {
    throw invalid('This password is too common. Choose another one.');
  }
}

const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

module.exports = { assertStrongPassword, hashPassword, minLengthFor };
