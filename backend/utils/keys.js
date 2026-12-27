const { hkdfSync } = require('crypto');
const { env } = require('../config/env');

/** A key of its own for each purpose, so one kind of signature is never valid as another. */
const derivedKey = (purpose) =>
  Buffer.from(hkdfSync('sha256', env.ACCESS_TOKEN_SECRET, 'somclass', purpose, 32));

module.exports = { derivedKey };
