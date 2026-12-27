// The codes of authenticator apps: RFC 6238, with the settings every app knows
// (SHA-1, 6 digits, a new code each 30 seconds).
const { createHmac, timingSafeEqual } = require('crypto');

const STEP_S = 30;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32(bytes) {
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  return bits.match(/.{1,5}/g).map((five) => ALPHABET[parseInt(five.padEnd(5, '0'), 2)]).join('');
}

const fromBase32 = (text) => {
  const bits = [...text].map((letter) => ALPHABET.indexOf(letter).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g).map((eight) => parseInt(eight, 2)));
};

function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  const offset = mac[19] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

const stepAt = (now = Date.now()) => Math.floor(now / 1000 / STEP_S);

/** The step this code belongs to, or null. A phone's clock may be 30 seconds off. */
function matchStep(secret, code, now) {
  const current = stepAt(now);
  const given = Buffer.from(String(code));
  if (given.length !== 6) return null;
  return [current, current - 1, current + 1].find((step) => timingSafeEqual(Buffer.from(codeAt(secret, step)), given)) ?? null;
}

module.exports = { base32, fromBase32, codeAt, stepAt, matchStep };
