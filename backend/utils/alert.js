const { env } = require('../config/env');
const logger = require('./logger');

const QUIET_MS = 10 * 60_000;
const lastSent = new Map();

/**
 * Tells the operator that something is wrong, through a webhook that takes
 * `{ text }` (Telegram, Slack). The same text goes out once per 10 minutes.
 * Never put names, phone numbers or request bodies in it. Never throws.
 */
async function alert(text) {
  const now = Date.now();
  if (!env.ALERT_WEBHOOK_URL || now - (lastSent.get(text) ?? 0) < QUIET_MS) return false;
  for (const [key, at] of lastSent) if (now - at >= QUIET_MS) lastSent.delete(key);
  lastSent.set(text, now);
  try {
    const res = await fetch(env.ALERT_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: `SOMclass (${env.DB_NAME}): ${text}` }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (err) {
    // Without the address: it contains the key
    logger.error('alert not delivered', { error: err.message });
    return false;
  }
}

module.exports = { alert };
