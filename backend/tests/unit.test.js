require('./setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const User = require('../models/User');
const { parseEnv } = require('../config/env');
const { scoped } = require('../utils/tenantScope');
const { assertStrongPassword } = require('../utils/passwordPolicy');
const { normalizePhone } = require('../utils/validate');
const errorHandler = require('../middlewares/errorHandler');

test.after(() => db.close());

const validEnv = {
  NODE_ENV: 'production',
  DB_NAME: 'somclass_prod',
  DB_USER: 'app',
  DB_PASSWORD: 'x',
  ACCESS_TOKEN_SECRET: 'a'.repeat(64),
  RATE_LIMITING: 'true',
  TWO_FACTOR_REQUIRED: 'true',
  CORS_ORIGIN: 'https://somclass.com',
};

test('env: accepts a complete configuration', () => {
  assert.equal(parseEnv(validEnv).PORT, 4100);
  // An empty line in .env keeps the default
  assert.equal(parseEnv({ ...validEnv, DB_POOL_MAX: '' }).DB_POOL_MAX, 5);
  assert.equal(parseEnv({ ...validEnv, DB_POOL_MAX: '12' }).DB_POOL_MAX, 12);
});

test('env: rejects weak, malformed or missing values without printing them', () => {
  const cases = {
    ACCESS_TOKEN_SECRET: 'short-secret',
    REFRESH_TOKEN_EXPIRES_IN: 'soon',
    DB_PASSWORD: '',
    DB_NAME: undefined,
    CORS_ORIGIN: '*',
    DB_POOL_MAX: '0',
  };
  for (const [key, value] of Object.entries(cases)) {
    assert.throws(
      () => parseEnv({ ...validEnv, [key]: value }),
      (err) => err.message.includes(key) && !err.message.includes('short-secret'),
      key
    );
  }
});

test('scoped: requires a school', () => {
  assert.throws(() => scoped(User, null), /schoolId is required/);
});

test('phones: every local spelling becomes one international number', () => {
  for (const phone of ['0915123456', '915 123 456', '+251-915-123456', '251915123456', '00251915123456']) {
    assert.equal(normalizePhone(phone), '+251915123456', phone);
  }
  assert.equal(normalizePhone('0612345678', '+252'), '+252612345678');
  for (const bad of ['', 'ahmed', '12', '+0915123456', '0915 12x', null]) assert.equal(normalizePhone(bad), null, String(bad));
});

test('password policy: length by role, common passwords', () => {
  assert.throws(() => assertStrongPassword('short', 'teacher'), /at least 8/);
  assert.throws(() => assertStrongPassword('elevenchars', 'school_admin'), { code: 'PASSWORD_TOO_SHORT' });
  assert.throws(() => assertStrongPassword('Password123', 'teacher'), /too common/);
  assert.throws(() => assertStrongPassword(undefined, 'teacher'), /at least 8/);
  assert.doesNotThrow(() => assertStrongPassword('galab-wanaagsan', 'school_admin'));
});

test('errors: unexpected details stay on the server in production', () => {
  // The handler reads env at load time, so run it in a production process.
  const { execFileSync } = require('node:child_process');
  const script = `
    const handler = require('./middlewares/errorHandler');
    const res = { status(s) { this.s = s; return this; }, json(b) { console.log(JSON.stringify({ s: this.s, ...b })); } };
    process.stderr.write = () => true;
    handler(new Error('SELECT secret FROM Users'), { id: 'r1', method: 'GET', originalUrl: '/api/users/7?x=1' }, res, () => {});`;
  const out = execFileSync(process.execPath, ['-e', script], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, ...validEnv, ALERT_WEBHOOK_URL: '' },
    encoding: 'utf8',
  });
  const body = JSON.parse(out.trim().split('\n').pop());
  assert.deepEqual([body.s, body.message, body.requestId], [500, 'Something went wrong', 'r1']);
  assert.equal(errorHandler.length, 4);
});

test('env: e-mail alerts need a mail server, and a password goes with a user', () => {
  const mail = { ALERT_EMAIL_TO: 'office@example.com', SMTP_HOST: 'smtp.example.com', SMTP_USER: 'alerts@example.com', SMTP_PASSWORD: 'p' };
  assert.deepEqual(parseEnv({ ...validEnv, ...mail, ALERT_EMAIL_TO: 'a@example.com, b@example.com' }).ALERT_EMAIL_TO, ['a@example.com', 'b@example.com']);
  assert.equal(parseEnv({ ...validEnv, ...mail, SMTP_PORT: '' }).SMTP_PORT, 587);
  const cases = {
    ALERT_EMAIL_TO: { ALERT_EMAIL_TO: 'office' },
    SMTP_HOST: { SMTP_HOST: '' },
    SMTP_PASSWORD: { SMTP_PASSWORD: '' },
    ALERT_EMAIL_FROM: { SMTP_USER: 'login-name' },
    SMTP_PORT: { SMTP_PORT: '70000' },
  };
  for (const [key, change] of Object.entries(cases)) {
    assert.throws(() => parseEnv({ ...validEnv, ...mail, ...change }), (err) => err.message.includes(key), key);
  }
});

/** A mail server on this computer that takes any message and remembers it. */
function fakeMailServer() {
  const seen = { logins: [], mails: [] };
  const server = require('node:net').createServer((socket) => {
    let buffer = '';
    let lines = null;
    let mail = { to: [] };
    const say = (line) => socket.write(`${line}\r\n`);
    say('220 mail.test ESMTP');
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      buffer += chunk;
      for (let end = buffer.indexOf('\r\n'); end !== -1; end = buffer.indexOf('\r\n')) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (lines) {
          if (line !== '.') lines.push(line);
          else {
            seen.mails.push({ ...mail, text: lines.join('\n') });
            [lines, mail] = [null, { to: [] }];
            say('250 queued');
          }
          continue;
        }
        const verb = line.split(' ')[0].toUpperCase();
        if (verb === 'EHLO') say('250-mail.test\r\n250 AUTH PLAIN');
        else if (verb === 'AUTH') {
          seen.logins.push(Buffer.from(line.split(' ')[2] ?? '', 'base64').toString());
          say('235 accepted');
        } else if (verb === 'RCPT') {
          mail.to.push(line);
          say('250 ok');
        } else if (verb === 'DATA') {
          lines = [];
          say('354 go on');
        } else if (verb === 'STARTTLS') say('454 TLS not available');
        else if (verb === 'QUIT') socket.end('221 bye\r\n');
        else say('250 ok');
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, seen, port: server.address().port })));
}

test('alerts: e-mail reaches the mail server once per 10 minutes, never in the clear in production', async () => {
  const { execFile } = require('node:child_process');
  const run = (env) =>
    new Promise((resolve, reject) => {
      const script = `
        const { alert } = require('./utils/alert');
        (async () => console.log(JSON.stringify({ first: await alert('the disk is full'), again: await alert('the disk is full') })))();`;
      execFile(process.execPath, ['-e', script], { cwd: require('path').join(__dirname, '..'), env: { ...process.env, ...env }, encoding: 'utf8' }, (err, stdout, stderr) =>
        err ? reject(err) : resolve({ result: JSON.parse(stdout.trim().split('\n').pop()), stderr })
      );
    });
  const { server, seen, port } = await fakeMailServer();
  const mail = {
    ALERT_WEBHOOK_URL: '',
    ALERT_EMAIL_TO: 'office@example.com, it@example.com',
    ALERT_EMAIL_FROM: '',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(port),
    SMTP_USER: 'alerts@example.com',
    SMTP_PASSWORD: 'mail-pass-1',
  };
  try {
    const { result } = await run({ ...mail, NODE_ENV: 'development' });
    assert.deepEqual(result, { first: ['email'], again: [] });
    assert.deepEqual(seen.logins, ['\0alerts@example.com\0mail-pass-1']);
    assert.equal(seen.mails.length, 1);
    const [sent] = seen.mails;
    assert.deepEqual(sent.to, ['RCPT TO:<office@example.com>', 'RCPT TO:<it@example.com>']);
    assert.match(sent.text, /^Subject: SOMclass \(somclass_test\): the disk is full$/m);
    assert.match(sent.text, /^From: alerts@example\.com$/m);

    // This server offers no STARTTLS: production refuses to log in without it
    const production = await run({ ...validEnv, ...mail });
    assert.deepEqual(production.result, { first: [], again: [] });
    assert.equal(seen.logins.length, 1);
    assert.match(production.stderr, /alert not delivered.*"to":"email"/);
    assert.ok(!production.stderr.includes('mail-pass-1'));
  } finally {
    server.close();
  }
});
