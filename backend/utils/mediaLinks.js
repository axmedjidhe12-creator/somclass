const { createHmac, timingSafeEqual } = require('crypto');
const { derivedKey } = require('./keys');

const KEY = derivedKey('media links');
const STEP_S = 30 * 60;

const signature = (key, expires) => createHmac('sha256', KEY).update(`${key}\n${expires}`).digest('base64url');

/**
 * The query string that opens one stored photo. It works for 30 to 60 minutes,
 * and stays the same for 30, so the browser can use the photo it already has.
 */
function signLink(key, now = Date.now()) {
  const expires = (Math.floor(now / 1000 / STEP_S) + 2) * STEP_S;
  return `expires=${expires}&signature=${signature(key, expires)}`;
}

function isValidLink(key, query, now = Date.now()) {
  const { expires, signature: given } = query;
  if (typeof given !== 'string' || !/^\d{1,12}$/.test(expires) || Number(expires) * 1000 <= now) return false;
  const expected = Buffer.from(signature(key, expires));
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

module.exports = { signLink, isValidLink };
