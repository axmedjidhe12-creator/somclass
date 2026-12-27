const {
  app, db, api, login, platformLogin, cookieNamed, cookieOf, refresh, tokenFor,
  resetDatabase, createSchools, createUser, ORIGIN, PASSWORD,
} = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const AuditLog = require('../models/AuditLog');
const RefreshToken = require('../models/RefreshToken');
const User = require('../models/User');
const UserDevice = require('../models/UserDevice');

let schools;
before(async () => {
  await resetDatabase();
  schools = await createSchools();
});
after(() => db.close());

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);

test('two schools each have a user "ahmed", who signs in to their own school', async () => {
  for (const code of ['AAA', 'BBB']) {
    const { body } = await login(code, 'ahmed');
    assert.equal(body.user.id, schools[code].teacher.id);
    assert.equal(body.user.school.code, code);
  }
});

test('login accepts any way of writing the phone, and ignores case and spaces', async () => {
  for (const phone of ['+251915000001', '0915000001', '915000001', '251915000001', '00251 915 000 001']) {
    assert.equal((await login('aaa', phone)).body.user?.id, schools.AAA.teacher.id, phone);
  }
  assert.equal((await login(' bbb ', ' AHMED ')).body.user.id, schools.BBB.teacher.id);
});

test('a failed login never says which part was wrong', async () => {
  const answers = await Promise.all([
    login('AAA', 'ahmed', 'wrong-password'),
    login('AAA', 'nobody'),
    login('NOPE', 'ahmed'),
  ]);
  answers.forEach((res) => expectFailure(res, 401, 'LOGIN_FAILED'));
  assert.equal(new Set(answers.map((res) => res.body.message)).size, 1);
});

test('the platform and the schools have separate logins', async () => {
  assert.equal((await platformLogin('root2')).body.user.school, null);
  expectFailure(await platformLogin('ahmed'), 401, 'PLATFORM_LOGIN_FAILED');
  expectFailure(await login('AAA', 'root2'), 401, 'LOGIN_FAILED');
  expectFailure(await login('', 'root2'), 400, 'REQUIRED');
});

test('the access token holds no personal data, and the refresh cookie is protected', async () => {
  const res = await login('AAA', 'admin');
  const claims = jwt.decode(res.body.accessToken);
  assert.deepEqual(Object.keys(claims).sort(), ['exp', 'iat', 'jti', 'role', 'sid', 'sub']);
  assert.equal(claims.exp - claims.iat, 15 * 60);

  for (const name of ['somclass_rt', 'somclass_device']) {
    for (const part of [/HttpOnly/, /SameSite=Strict/, /Path=\/api\/auth/]) assert.match(cookieNamed(res, name), part);
  }
  const token = cookieOf(res).split('=')[1];
  assert.equal(await RefreshToken.count({ where: { token_hash: token } }), 0, 'stored hashed');
  assert.ok(!JSON.stringify(res.body).includes(token));
});

test('a refresh token works once; using an old one again ends the whole session', async () => {
  const first = cookieOf(await login('AAA', 'admin'));
  const second = cookieOf(await refresh(first));
  assert.notEqual(first, second);

  // Lost answer on a weak network: the same token straight away is a retry.
  assert.equal((await refresh(first)).status, 200);

  await RefreshToken.update({ revoked_at: new Date(Date.now() - 60_000) }, { where: { rotated: true } });
  expectFailure(await refresh(first), 401, 'UNAUTHENTICATED');
  expectFailure(await refresh(second), 401, 'UNAUTHENTICATED');
  assert.equal(await AuditLog.count({ where: { action: 'auth.session.reuse', user_id: schools.AAA.admin.id } }), 1);
});

test('several tabs refreshing at the same moment all stay signed in', async () => {
  let cookie = cookieOf(await login('AAA', 'admin'));
  for (let round = 0; round < 5; round++) {
    const answers = await Promise.all(Array.from({ length: 5 }, () => refresh(cookie)));
    assert.deepEqual(answers.map(({ status }) => status), [200, 200, 200, 200, 200]);
    cookie = cookieOf(answers[4]);
  }
});

test('logout ends only that session, and works without an access token', async () => {
  const phone = cookieOf(await login('AAA', 'admin'));
  const laptop = cookieOf(await login('AAA', 'admin'));
  assert.equal((await api('post', '/api/auth/logout').set('Cookie', phone)).status, 200);
  assert.equal((await refresh(phone)).status, 401);
  assert.equal((await refresh(laptop)).status, 200);
});

test('refresh and logout need the header that other sites cannot send', async () => {
  const cookie = cookieOf(await login('AAA', 'admin'));
  for (const path of ['/api/auth/refresh', '/api/auth/logout']) {
    const res = await request(app).post(path).set('Origin', ORIGIN).set('Cookie', cookie);
    expectFailure(res, 403, 'FORBIDDEN');
  }
  assert.equal((await refresh(cookie)).status, 200);
});

test('five failures lock the account for 15 minutes, even sent in parallel', async () => {
  const user = await createUser(schools.AAA.id, 'locked', 'teacher');
  await Promise.all(Array.from({ length: 5 }, () => login('AAA', 'locked', 'wrong')));
  expectFailure(await login('AAA', 'locked'), 429, 'ACCOUNT_LOCKED');
  assert.equal(await AuditLog.count({ where: { action: 'auth.lockout', user_id: user.id } }), 1);

  await User.update({ locked_until: new Date(Date.now() - 1000) }, { where: { id: user.id } });
  assert.equal((await login('AAA', 'locked')).status, 200);
});

test('a stranger who guesses cannot lock out the owner, whose own browser is counted apart', async () => {
  const user = await createUser(schools.AAA.id, 'target', 'teacher');
  const device = cookieOf(await login('AAA', 'target'), 'somclass_device');
  const mine = (password) => login('AAA', 'target', password).set('Cookie', device);
  const stranger = (password) => login('AAA', 'target', password);

  for (let i = 0; i < 5; i++) await stranger('wrong');
  expectFailure(await stranger(), 429, 'ACCOUNT_LOCKED');
  assert.equal((await mine()).status, 200);
  // A good sign-in there does not give the stranger five more guesses
  expectFailure(await stranger(), 429, 'ACCOUNT_LOCKED');

  // The own browser has the same limit, so a stolen one does not help either
  for (let i = 0; i < 4; i++) expectFailure(await mine('wrong'), 401, 'LOGIN_FAILED');
  expectFailure(await mine('wrong'), 429, 'ACCOUNT_LOCKED');
  expectFailure(await mine(), 429, 'ACCOUNT_LOCKED');

  // The cookie of one user says nothing about another, and an invented one nothing at all
  await createUser(schools.AAA.id, 'target2', 'teacher');
  for (const cookie of [device, `somclass_device=${'a'.repeat(43)}`]) {
    await User.update({ failed_logins: 0, locked_until: null }, { where: { username: 'target2' } });
    for (let i = 0; i < 5; i++) await login('AAA', 'target2', 'wrong').set('Cookie', cookie);
    expectFailure(await login('AAA', 'target2'), 429, 'ACCOUNT_LOCKED');
  }

  // A new password from the administrator starts everything afresh
  const reset = await api('post', `/api/users/${user.id}/reset-password`, await tokenFor('AAA', 'admin'));
  assert.equal((await stranger(reset.body.temporaryPassword)).status, 200);
  assert.equal(await UserDevice.count({ where: { user_id: user.id } }), 1);
});

test('failures more than 15 minutes old do not count', async () => {
  const user = await createUser(schools.AAA.id, 'forgetful', 'teacher');
  for (let i = 0; i < 4; i++) await login('AAA', 'forgetful', 'wrong');
  await User.update({ last_failed_login_at: new Date(Date.now() - 16 * 60_000) }, { where: { id: user.id } });
  expectFailure(await login('AAA', 'forgetful', 'wrong'), 401, 'LOGIN_FAILED');
  assert.equal((await login('AAA', 'forgetful')).status, 200);
});

test('one address is limited after 10 failures a minute; good logins are not counted', async () => {
  const from = (identifier) =>
    login('AAA', identifier, identifier === 'admin' ? PASSWORD : 'wrong').set('X-Forwarded-For', '10.99.0.1');
  for (let i = 0; i < 12; i++) assert.equal((await from('admin')).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await from(`guess${i}`)).status, 401);
  expectFailure(await from('guess10'), 429, 'RATE_LIMITED');
});

test('changing the password keeps this session and ends the others', async () => {
  const user = await createUser(schools.AAA.id, 'changer', 'teacher', { must_change_password: true });
  const here = await login('AAA', 'changer');
  const other = cookieOf(await login('AAA', 'changer'));
  const token = here.body.accessToken;

  expectFailure(await api('get', '/api/dashboard/overview', token), 403, 'PASSWORD_CHANGE_REQUIRED');
  const change = (currentPassword, newPassword) =>
    api('post', '/api/auth/change-password', token).set('Cookie', cookieOf(here)).send({ currentPassword, newPassword });
  expectFailure(await change('wrong', 'Cusub-Oo-Adag'), 400, 'PASSWORD_INCORRECT');
  expectFailure(await change(PASSWORD, PASSWORD), 400, 'PASSWORD_UNCHANGED');
  expectFailure(await change(PASSWORD, 'short'), 400, 'PASSWORD_TOO_SHORT');

  const changed = await change(PASSWORD, 'Cusub-Oo-Adag');
  assert.equal(changed.body.user.must_change_password, false);
  assert.equal((await api('get', '/api/dashboard/overview', token)).status, 200);
  assert.equal((await refresh(cookieOf(here))).status, 200);
  assert.equal((await refresh(other)).status, 401);
  expectFailure(await login('AAA', 'changer'), 401, 'LOGIN_FAILED');
  await user.reload();
  assert.ok(user.password.startsWith('$2b$12$'));
});

test('a deactivated user is out at once, on every device', async () => {
  const user = await createUser(schools.AAA.id, 'leaver', 'teacher');
  const session = await login('AAA', 'leaver');
  const admin = await tokenFor('AAA', 'admin');
  assert.equal((await api('post', `/api/users/${user.id}/deactivate`, admin)).status, 200);

  expectFailure(await api('get', '/api/auth/me', session.body.accessToken), 401, 'UNAUTHENTICATED');
  assert.equal((await refresh(cookieOf(session))).status, 401);
  expectFailure(await login('AAA', 'leaver'), 403, 'ACCOUNT_INACTIVE');
  expectFailure(await login('AAA', 'leaver', 'wrong'), 401, 'LOGIN_FAILED');

  assert.equal((await api('post', `/api/users/${user.id}/activate`, admin)).status, 200);
  assert.equal((await login('AAA', 'leaver')).status, 200);
});

test('a role change applies to requests already signed in', async () => {
  const user = await createUser(schools.AAA.id, 'mover', 'school_admin');
  const token = await tokenFor('AAA', 'mover');
  assert.equal((await api('get', '/api/users', token)).status, 200);
  await User.update({ role_id: 4 }, { where: { id: user.id } });
  expectFailure(await api('get', '/api/users', token), 403, 'FORBIDDEN');
});

test('/auth/me describes the user and never includes secrets', async () => {
  const { body } = await api('get', '/api/auth/me', await tokenFor('AAA', 'ahmed'));
  assert.equal(body.user.role_key, 'teacher');
  assert.ok(body.user.permissions.includes('grades.enter'));
  assert.ok(!/password_hash|\$2b\$|failed_logins|locked_until/.test(JSON.stringify(body)));
});

test('forged and foreign tokens are refused', async () => {
  const claims = { sid: schools.AAA.id, role: 'school_admin' };
  const options = { subject: String(schools.AAA.admin.id) };
  for (const token of [
    jwt.sign(claims, 'b'.repeat(64), options),
    jwt.sign(claims, '', { ...options, algorithm: 'none' }),
    jwt.sign(claims, 'a'.repeat(64), { ...options, expiresIn: -1 }),
    'nonsense',
  ]) {
    expectFailure(await api('get', '/api/auth/me', token), 401, 'UNAUTHENTICATED');
  }
});
