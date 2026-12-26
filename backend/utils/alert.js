const { env } = require('../config/env');
const logger = require('./logger');

const QUIET_MS = 10 * 60_000;
const lastSent = new Map();
let mailer;

/** A webhook that takes `{ text }` (Telegram, Slack). */
async function toWebhook(message) {
  const res = await fetch(env.ALERT_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** E-mail through the mail server of SMTP_*, connected on the first alert. */
async function toEmail(message) {
  if (!mailer) {
    const nodemailer = require('nodemailer');
    mailer = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      // 465 is TLS from the start; elsewhere STARTTLS, which production insists on,
      // so the password never crosses the network in the clear
      secure: env.SMTP_PORT === 465,
      requireTLS: env.NODE_ENV === 'production' && env.SMTP_PORT !== 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      // Alerts carry only text: never read a file or an address into a message
      disableFileAccess: true,
      disableUrlAccess: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  await mailer.sendMail({
    from: env.ALERT_EMAIL_FROM ?? env.SMTP_USER,
    to: env.ALERT_EMAIL_TO,
    subject: message.length > 120 ? `${message.slice(0, 117)}...` : message,
    text: `${message}\n\nSent by SOMclass at ${new Date().toISOString()}.`,
  });
}

/** The ways alerts go out on this server: 'webhook', 'email', both or none. */
function alertWays() {
  return [env.ALERT_WEBHOOK_URL && 'webhook', env.ALERT_EMAIL_TO && 'email'].filter(Boolean);
}

/**
 * Tells the operator that something is wrong, by webhook and/or e-mail. The
 * same text goes out once per 10 minutes. Never put names, phone numbers or
 * request bodies in it. Never throws; resolves to the ways it reached.
 */
async function alert(text) {
  const ways = alertWays();
  const now = Date.now();
  if (!ways.length || now - (lastSent.get(text) ?? 0) < QUIET_MS) return [];
  for (const [key, at] of lastSent) if (now - at >= QUIET_MS) lastSent.delete(key);
  lastSent.set(text, now);

  const message = `SOMclass (${env.DB_NAME}): ${text}`;
  const send = { webhook: toWebhook, email: toEmail };
  const reached = await Promise.all(
    ways.map(async (way) => {
      try {
        await send[way](message);
        return way;
      } catch (err) {
        // The reason only: the webhook address contains its key
        logger.error('alert not delivered', { to: way, error: err.message });
        return null;
      }
    })
  );
  return reached.filter(Boolean);
}

module.exports = { alert, alertWays };
