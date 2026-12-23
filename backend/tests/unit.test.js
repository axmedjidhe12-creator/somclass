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
