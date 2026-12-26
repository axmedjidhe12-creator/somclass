// npm run alert:test: sends one test alert by each way that is set up, and says
// which arrived at the other end. A failure's reason is in the log line above.
const { alert, alertWays } = require('../utils/alert');

(async () => {
  const ways = alertWays();
  if (!ways.length) {
    console.log('No alert is set up: fill in ALERT_WEBHOOK_URL, or ALERT_EMAIL_TO and SMTP_*.');
    process.exit(1);
  }
  const reached = await alert(`test message, ${new Date().toISOString()}`);
  for (const way of ways) console.log(`${way}: ${reached.includes(way) ? 'sent' : 'NOT sent'}`);
  process.exit(reached.length === ways.length ? 0 : 1);
})();
