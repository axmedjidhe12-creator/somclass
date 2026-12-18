const { app, db, api, login, resetDatabase, seedAll, ORIGIN } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const Client = require('../models/Client');
const User = require('../models/User');
const Role = require('../models/Role');
const RolePermission = require('../models/RolePermission');
const { hashPassword } = require('../utils/passwordPolicy');
const { scoped } = require('../utils/tenantScope');
const { ROLE_IDS } = require('../seeds/roles');

const PASSWORD = 'galab-wanaagsan';
const schools = {};
let passwordHash;

const createUser = async (username, roleKey, clientId, extra = {}) =>
  User.create({
    first_name: username,
    last_name: 'Test',
    username,
    email: `${username}@example.com`,
    password: passwordHash,
    role_id: ROLE_IDS[roleKey],
    record_client_id: clientId,
    active: true,
    ...extra,
  });

const tokenFor = async (username) => {
  const res = await login(username, PASSWORD);
  assert.ok(res.body.accessToken, `login failed for ${username}: ${JSON.stringify(res.body)}`);
  return res.body.accessToken;
};

before(async () => {
  [passwordHash] = await Promise.all([hashPassword(PASSWORD), resetDatabase()]);
  for (const name of ['a', 'b']) {
    const client = await Client.create({ full_name: `School ${name}`, email: `${name}@example.com` });
    schools[name] = {
      id: client.id,
      admin: await createUser(`admin_${name}`, 'school_admin', client.id),
      teacher: await createUser(`teacher_${name}`, 'teacher', client.id),
    };
  }
  await createUser('root2', 'super_admin', 1);
});
after(() => db.close());

test('seeding again changes nothing and never resets the admin', async () => {
  const before = await User.findOne({ where: { username: 'admin' } });
  const grants = await RolePermission.count();
  await seedAll();
  const again = await User.findOne({ where: { username: 'admin' } });
  assert.equal(again.password, before.password);
  assert.equal(await RolePermission.count(), grants);
});

test('database endpoints and public sign-up no longer exist', async () => {
  const token = await tokenFor('root2');
  for (const path of ['/sync-database', '/sync-and-migration', '/db-alter/sync-migrations', '/db-alter/sync-seed']) {
    assert.equal((await api('post', path).send({})).status, 404, path);
    assert.equal((await api('post', path, token).send({})).status, 404, path);
  }
  const body = { username: 'x', password: PASSWORD, role: 12, first_name: 'x', last_name: 'x', email: 'x@x.x' };
  await api('post', '/api/auth/register').send(body);
  await api('post', '/api/auth/create_account1').send(body);
  assert.equal(await User.count({ where: { username: 'x' } }), 0);
});

test('every API route needs a token', async () => {
  for (const path of ['/api/users', '/api/roles', '/api/clients', '/api/companies', '/api/dashboard/overview', '/api/nope']) {
    assert.equal((await api('get', path)).status, 401, path);
  }
});

test('responses carry a request id, and unknown origins get no CORS access', async () => {
  const res = await api('get', '/api/branding/public');
  assert.match(res.headers['x-request-id'], /^[0-9a-f-]{36}$/);
  assert.equal(res.body.appName, 'SOMclass');
  const other = await request(app).get('/api/branding/public').set('Origin', 'https://evil.example');
  assert.equal(other.headers['access-control-allow-origin'], undefined);
});

test('first admin must replace the temporary password before anything else', async () => {
  const first = await login('admin', 'First-Admin-Pass-1');
  const { accessToken, user } = first.body;
  assert.equal(user.must_change_password, true);
  assert.equal(first.body.rt, undefined);
  const cookie = first.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);

  const blocked = await api('get', '/api/users', accessToken);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'PASSWORD_CHANGE_REQUIRED');

  const change = (password) =>
    api('put', '/api/users/profile/update', accessToken).send({
      id: user.id,
      old_password: 'First-Admin-Pass-1',
      password,
    });
  assert.equal((await change('short')).body.error, true);
  assert.equal((await change('First-Admin-Pass-1')).body.error, true);
  assert.equal((await change('Cusub-Oo-Adag-22')).body.passwordChanged, true);

  const refreshed = await api('post', '/api/user/token/reqtoken').set('Cookie', cookie.split(';')[0]);
  assert.equal(refreshed.body.user.must_change_password, false);
  assert.equal((await api('get', '/api/users', refreshed.body.accessToken)).status, 200);
});

test('a user cannot change their own role or another profile', async () => {
  const { teacher, admin } = schools.a;
  const token = await tokenFor('teacher_a');
  await api('put', '/api/users/profile/update', token).send({ id: teacher.id, first_name: 'New', role: 1 });
  await teacher.reload();
  assert.equal(teacher.first_name, 'New');
  assert.equal((await User.findOne({ where: { id: teacher.id, role_id: ROLE_IDS.teacher } }))?.id, teacher.id);

  const other = await api('put', '/api/users/profile/update', token).send({ id: admin.id, first_name: 'Hacked' });
  assert.equal(other.status, 403);
});

test('a school admin sees and edits only their own school', async () => {
  const token = await tokenFor('admin_a');
  const list = await api('get', '/api/users', token);
  assert.deepEqual(list.body.map((u) => u.username).sort(), ['admin_a', 'teacher_a']);

  const victim = schools.b.teacher;
  assert.equal((await api('get', `/api/users/${victim.id}`, token)).status, 404);
  assert.equal((await api('put', '/api/users', token).send({ id: victim.id, first_name: 'Hacked' })).status, 404);
  await victim.update({ active: false });
  assert.equal((await api('delete', '/api/users', token).send({ id: victim.id })).status, 404);
  await victim.reload();
  assert.equal(victim.first_name, 'teacher_b');
  await victim.update({ active: true });

  const roles = await api('get', '/api/roles', token);
  const names = roles.body.flatMap((r) => r.users.map((u) => u.id));
  assert.ok(!names.includes(victim.id));

  assert.equal((await api('get', '/api/clients', token)).body.error, true);
  assert.equal((await api('get', '/api/dashboard/overview', token)).body.stats.users, 2);
});

test('user details never include password hashes or tokens', async () => {
  const token = await tokenFor('admin_a');
  const { body } = await api('get', `/api/users/${schools.a.teacher.id}`, token);
  assert.equal(body.username, 'teacher_a');
  for (const key of ['password', 'refresh_token', 'reset_password_token', 'device_otp']) {
    assert.ok(!(key in body), key);
  }
});

test('a school admin cannot create or promote a platform user', async () => {
  const token = await tokenFor('admin_a');
  const create = (extra) =>
    api('post', '/api/users', token).send({
      first_name: 'N', last_name: 'U', username: 'newuser', password: PASSWORD, active: true, ...extra,
    });

  assert.equal((await create({ role: ROLE_IDS.super_admin })).body.error, true);
  assert.equal((await create({ role: ROLE_IDS.teacher, permissions: '17' })).status, 403);
  assert.equal((await create({ role: ROLE_IDS.teacher, password: '' })).body.error, true);
  assert.equal(await User.count({ where: { username: 'newuser' } }), 0);

  // The school in the request is ignored
  assert.equal((await create({ role: ROLE_IDS.teacher, record_client_id: schools.b.id })).status, 200);
  const created = await User.findOne({ where: { username: 'newuser' } });
  assert.equal(created.record_client_id, schools.a.id);
  assert.equal(created.must_change_password, true);

  const promote = await api('put', '/api/users', token).send({ id: created.id, role: ROLE_IDS.super_admin });
  assert.equal(promote.status, 404);
});

test('a school admin manages only their own custom roles', async () => {
  const token = await tokenFor('admin_a');
  assert.equal((await api('put', '/api/roles', token).send({ id: ROLE_IDS.teacher, role: 'X' })).body.error, true);

  await api('post', '/api/roles', token).send({ role: 'Librarian', record_client_id: schools.b.id });
  const role = await Role.findOne({ where: { role: 'Librarian' } });
  assert.equal(role.record_client_id, schools.a.id);
  assert.equal((await api('put', '/api/roles', token).send({ id: role.id, permissions: [17] })).status, 403);
  assert.equal((await api('put', '/api/roles', token).send({ id: role.id, permissions: [110] })).status, 200);
  assert.equal(await RolePermission.count({ where: { role_id: role.id } }), 1);

  const otherToken = await tokenFor('admin_b');
  assert.equal((await api('delete', '/api/roles', otherToken).send({ id: role.id })).status, 404);
  assert.equal((await api('delete', '/api/roles', token).send({ id: role.id })).status, 200);

  const visible = await api('get', '/api/roles/permissions', token);
  const all = visible.body.flatMap((c) => c.permissions.map((p) => p.permission));
  assert.ok(all.includes('students.view') && !all.includes('Manage Clients'));
});

test('scoped: a where clause cannot reach another school', async () => {
  const { Op } = require('sequelize');
  const users = scoped(User, schools.a.id);
  const victim = schools.b.teacher;
  assert.equal(await users.findByPk(victim.id), null);
  assert.equal(await users.findByPk(undefined), null);
  assert.equal(await users.count({ where: { record_client_id: schools.b.id } }), 0);
  const or = await users.findAll({ where: { [Op.or]: [{ id: victim.id }, { username: 'admin_a' }] } });
  assert.deepEqual(or.map((u) => u.username), ['admin_a']);
  await users.update({ first_name: 'Hacked', record_client_id: schools.b.id }, { where: { id: victim.id } });
  assert.equal(await users.destroy({ where: { id: victim.id } }), 0);
  await victim.reload();
  assert.equal(victim.first_name, 'teacher_b');
});

test('roles get the permissions of the specification', async () => {
  const { ROLE_PERMISSIONS } = require('../seeds/permissions');
  const sessions = { school_admin: 'admin_a', teacher: 'teacher_a', super_admin: 'root2' };
  for (const [roleKey, username] of Object.entries(sessions)) {
    const { body } = await login(username, PASSWORD);
    assert.equal(body.user.role_key, roleKey);
    assert.deepEqual(body.user.permissions.toSorted(), [...new Set(ROLE_PERMISSIONS[roleKey])].sort(), roleKey);
  }
  assert.ok(!ROLE_PERMISSIONS.super_admin.some((p) => /^(students|fees|grades)\./.test(p)));
  assert.ok(!ROLE_PERMISSIONS.parent.includes('fees.payments.create'));
});

test('logout and deactivation end the session', async () => {
  const session = await login('teacher_b', PASSWORD);
  const cookie = session.headers['set-cookie'][0].split(';')[0];
  const refresh = () => api('post', '/api/user/token/reqtoken').set('Cookie', cookie);
  assert.equal((await refresh()).status, 200);
  await schools.b.teacher.update({ active: false });
  assert.equal((await refresh()).status, 403);
  await schools.b.teacher.update({ active: true });
  assert.equal((await api('delete', '/api/user/logout', session.body.accessToken)).status, 200);
  assert.equal((await refresh()).status, 403);
  assert.ok(ORIGIN);
});
