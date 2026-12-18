require('./setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../database');
const User = require('../models/User');
const { parseEnv } = require('../config/env');
const { scoped } = require('../utils/tenantScope');
const { assertStrongPassword } = require('../utils/passwordPolicy');
const errorHandler = require('../middlewares/errorHandler');

test.after(() => db.close());

const validEnv = {
  NODE_ENV: 'production',
  DB_NAME: 'somclass_prod',
  DB_USER: 'app',
  DB_PASSWORD: 'x',
  ACCESS_TOKEN_SECRET: 'a'.repeat(64),
  REFRESH_TOKEN_SECRET: 'b'.repeat(64),
};

test('env: accepts a complete configuration', () => {
  assert.equal(parseEnv(validEnv).PORT, 4000);
});

test('env: rejects weak, example, equal or missing values without printing them', () => {
  const cases = {
    ACCESS_TOKEN_SECRET: 'short-secret',
    REFRESH_TOKEN_SECRET: validEnv.ACCESS_TOKEN_SECRET,
    DB_PASSWORD: '',
    DB_NAME: undefined,
    CORS_ORIGIN: '*',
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

test('password policy: length by role, common passwords', () => {
  assert.throws(() => assertStrongPassword('short', 'teacher'), /at least 8/);
  assert.throws(() => assertStrongPassword('elevenchars', 'school_admin'), /at least 12/);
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
    handler(new Error('SELECT secret FROM Users'), { id: 'r1' }, res, () => {});`;
  const out = execFileSync(process.execPath, ['-e', script], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'production', DB_PASSWORD: 'x' },
    encoding: 'utf8',
  });
  const body = JSON.parse(out.trim().split('\n').pop());
  assert.deepEqual([body.s, body.message, body.requestId], [500, 'Something went wrong', 'r1']);
  assert.equal(errorHandler.length, 4);
});
