const { db, api, login, platformLogin, cookieOf, refresh, resetDatabase, createSchools, createUser, PASSWORD } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');
const AuditLog = require('../models/AuditLog');
const UserTwoFactor = require('../models/UserTwoFactor');
const { signLink, isValidLink } = require('../utils/mediaLinks');
const { base32, fromBase32, codeAt, matchStep, stepAt } = require('../utils/totp');

const ROOT = path.join(__dirname, '..');
before(async () => {
  await resetDatabase();
  await createSchools();
});
after(() => db.close());

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const withCode = (username, code, password = PASSWORD) =>
  api('post', '/api/auth/platform/login').send({ identifier: username, password, code });
const post = (session, name, body) =>
  api('post', `/api/auth/two-factor/${name}`, session.body.accessToken).set('Cookie', cookieOf(session)).send(body);

/** A Super Admin with the second step on, and the phone that makes the codes. */
async function enrolled(username) {
  const user = await createUser(1, username, 'super_admin');
  const session = await platformLogin(username);
  const secret = fromBase32((await post(session, 'setup', { password: PASSWORD })).body.secret);
  const confirmed = await post(session, 'confirm', { code: codeAt(secret, stepAt() - 1) });
  assert.equal(confirmed.status, 200);
  // Each code works once, so a test that needs more starts the count again
  const code = async () => {
    await UserTwoFactor.update({ last_step: null }, { where: { user_id: user.id } });
    return codeAt(secret, stepAt());
  };
  return { user, session, secret, code, confirmed, recovery: confirmed.body.recovery_codes };
}

test('codes are the ones of RFC 6238, and those just before and after count too', () => {
  const secret = Buffer.from('12345678901234567890');
  for (const [seconds, code] of [[1111111111, '050471'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']]) {
    assert.equal(codeAt(secret, Math.floor(seconds / 30)), code);
    for (const shift of [-30, 0, 30]) assert.equal(matchStep(secret, code, (seconds + shift) * 1000), Math.floor(seconds / 30));
    assert.equal(matchStep(secret, code, (seconds + 90) * 1000), null);
  }
  for (const bad of ['', '28708', '2870820', 'é87082']) assert.equal(matchStep(secret, bad, 1e12), null);
  assert.equal(base32(Buffer.from('foobar')), 'MZXW6YTBOI');
  assert.equal(String(fromBase32('MZXW6YTBOI')), 'foobar');
});

test('a photo link ends within the hour, and is the same for a while so browsers keep the photo', () => {
  const start = Date.parse('2026-12-27T08:00:00Z');
  const query = Object.fromEntries(new URLSearchParams(signLink('uploads/a.webp', start)));
  assert.equal(signLink('uploads/a.webp', start + 29 * 60_000), signLink('uploads/a.webp', start));
  assert.ok(isValidLink('uploads/a.webp', query, start + 59 * 60_000));
  assert.ok(!isValidLink('uploads/a.webp', query, start + 60 * 60_000));
  assert.ok(!isValidLink('uploads/b.webp', query, start));
  assert.ok(!isValidLink('uploads/a.webp', {}, start));
});

test('turning it on: the password first, then a right code; other devices are signed out', async () => {
  const user = await createUser(1, 'owner', 'super_admin');
  const session = await platformLogin('owner');
  const elsewhere = cookieOf(await platformLogin('owner'));
  assert.deepEqual(session.body.user.two_factor, { enabled: false, required: false });

  expectFailure(await post(session, 'setup', { password: 'wrong' }), 400, 'PASSWORD_INCORRECT');
  const { body } = await post(session, 'setup', { password: PASSWORD });
  assert.equal(body.uri, `otpauth://totp/SOMclass%3Aowner?secret=${body.secret}&issuer=SOMclass`);
  const stored = await UserTwoFactor.findByPk(user.id);
  assert.ok(!stored.secret.includes(body.secret) && !Buffer.from(stored.secret, 'base64').includes(fromBase32(body.secret)));

  // Started but not confirmed: it does not count yet
  expectFailure(await post(session, 'confirm', { code: '000000' }), 400, 'CODE_INCORRECT');
  assert.ok((await platformLogin('owner')).body.accessToken);

  const done = await post(session, 'confirm', { code: codeAt(fromBase32(body.secret), stepAt()) });
  assert.deepEqual(done.body.user.two_factor, { enabled: true, required: false });
  assert.equal(new Set(done.body.recovery_codes).size, 8);
  assert.match(done.body.recovery_codes[0], /^([A-Z2-7]{4}-){3}[A-Z2-7]{4}$/);
  assert.ok(!(await stored.reload()).recovery_codes.includes(done.body.recovery_codes[0].replaceAll('-', '')));

  assert.equal((await refresh(elsewhere)).status, 401);
  assert.equal((await refresh(cookieOf(session))).status, 200);
  expectFailure(await post(session, 'setup', { password: PASSWORD }), 409, 'TWO_FACTOR_IS_ON');
});

test('signing in: the password alone gives nothing, a code works once', async () => {
  const { user, secret } = await enrolled('phone');
  const asked = await platformLogin('phone');
  assert.deepEqual([asked.status, asked.body, asked.headers['set-cookie']], [200, { two_factor_required: true }, undefined]);
  // Only someone with the right password learns that there is a second step
  expectFailure(await withCode('phone', '123456', 'wrong'), 401, 'PLATFORM_LOGIN_FAILED');

  const code = codeAt(secret, stepAt());
  const [first, second] = await Promise.all([withCode('phone', ` ${code.slice(0, 3)} ${code.slice(3)}`), withCode('phone', code)]);
  assert.deepEqual([first.status, second.status].sort(), [200, 400]);
  expectFailure(await withCode('phone', code), 400, 'CODE_INCORRECT');
  const log = await AuditLog.findOne({ where: { action: 'auth.login.success', user_id: user.id }, order: [['id', 'DESC']] });
  assert.match(JSON.stringify(log.new_value), /app/);
});

test('five wrong codes lock like wrong passwords do', async () => {
  const { code } = await enrolled('guessed');
  for (let i = 0; i < 4; i++) expectFailure(await withCode('guessed', '12345x'), 400, 'CODE_INCORRECT');
  expectFailure(await withCode('guessed', '12345x'), 429, 'ACCOUNT_LOCKED');
  expectFailure(await withCode('guessed', await code()), 429, 'ACCOUNT_LOCKED');
});

test('without the phone: each recovery code works once, however it is typed', async () => {
  const { recovery, session, code } = await enrolled('lost');
  assert.equal((await withCode('lost', recovery[0].toLowerCase().replaceAll('-', ' '))).status, 200);
  expectFailure(await withCode('lost', recovery[0]), 400, 'CODE_INCORRECT');

  const renewed = await post(session, 'recovery-codes', { password: PASSWORD, code: await code() });
  expectFailure(await withCode('lost', recovery[1]), 400, 'CODE_INCORRECT');
  assert.equal((await withCode('lost', renewed.body.recovery_codes[1])).status, 200);
});

test('turning it off needs both the password and a code', async () => {
  const { session, code, recovery } = await enrolled('off');
  expectFailure(await post(session, 'off', { password: 'wrong', code: await code() }), 400, 'PASSWORD_INCORRECT');
  expectFailure(await post(session, 'off', { password: PASSWORD, code: '000000' }), 400, 'CODE_INCORRECT');
  const off = await post(session, 'off', { password: PASSWORD, code: recovery[0] });
  assert.equal(off.body.user.two_factor.enabled, false);
  assert.ok((await platformLogin('off')).body.accessToken);
});

test('users of schools have no second step, and nothing of it leaves the server', async () => {
  const admin = await login('AAA', 'admin');
  assert.equal(admin.body.user.two_factor, null);
  expectFailure(await post(admin, 'setup', { password: PASSWORD }), 403, 'FORBIDDEN');
  const { session } = await enrolled('quiet');
  const me = JSON.stringify((await api('get', '/api/auth/me', session.body.accessToken)).body);
  assert.ok(!/secret|recovery|last_step/.test(me));
});

test('the server script turns it off for someone who lost everything', async () => {
  const { session } = await enrolled('stranded');
  const run = (...args) => promisify(execFile)(process.execPath, ['scripts/reset2fa.js', ...args], { cwd: ROOT, env: process.env });
  assert.match((await run('stranded')).stdout, /is off/);
  assert.equal((await refresh(cookieOf(session))).status, 401);
  assert.ok((await platformLogin('stranded')).body.accessToken);
  await assert.rejects(run('nobody'), /no platform account/);
});

test('where it is required, a platform account can do nothing before it is set up', async () => {
  await createUser(1, 'fresh', 'super_admin');
  // The settings are read once, when the program starts
  const script = `
    const { api, login, platformLogin, db } = require('./tests/setup');
    const { env } = require('./config/env');
    (async () => {
      const { body } = await platformLogin('fresh');
      const token = body.accessToken;
      const refused = await api('get', '/api/platform/schools', token);
      const look = await api('get', '/api/branding', token);
      const school = await login('AAA', 'admin');
      const own = await api('get', '/api/users', school.body.accessToken);
      console.log(JSON.stringify([env.TWO_FACTOR_REQUIRED, body.user.two_factor, refused.status, refused.body.code, look.status, own.status]));
      await db.close();
    })();`;
  const { stdout } = await promisify(execFile)(process.execPath, ['-e', script], { cwd: ROOT, env: { ...process.env, TEST_TWO_FACTOR: 'true' } });
  assert.deepEqual(JSON.parse(stdout), [true, { enabled: false, required: true }, 403, 'TWO_FACTOR_SETUP_REQUIRED', 200, 200]);
});
