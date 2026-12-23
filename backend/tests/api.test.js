const {
  app, db, api, login, platformLogin, cookieOf, refresh, tokenFor,
  resetDatabase, seedAll, createSchools, createUser, PNG,
} = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const AuditLog = require('../models/AuditLog');
const Client = require('../models/Client');
const Role = require('../models/Role');
const RolePermission = require('../models/RolePermission');
const User = require('../models/User');
const { scoped } = require('../utils/tenantScope');
const { ROLE_IDS } = require('../seeds/roles');

let schools;
let admin;
let root;
before(async () => {
  await resetDatabase();
  schools = await createSchools();
  [admin, root] = [await tokenFor('AAA', 'admin'), await tokenFor('root2')];
});
after(() => db.close());

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const newUser = (extra) => ({ first_name: 'Hodan', last_name: 'Ali', username: 'hodan', role: ROLE_IDS.teacher, ...extra });

//#region platform wide
test('every API route declares a permission, or that it only concerns the caller', () => {
  const undeclared = [];
  const walk = (stack, name) => {
    for (const layer of stack) {
      if (layer.route) {
        const guarded = layer.route.stack.some(({ handle }) => Array.isArray(handle.permissions));
        if (!guarded) undeclared.push(`${name} ${Object.keys(layer.route.methods)} ${layer.route.path}`);
      } else if (layer.handle.stack) walk(layer.handle.stack, 'router');
    }
  };
  const { stack } = app.router;
  const signedInFrom = stack.findIndex((layer) => layer.handle.name === 'verifyJWT');
  assert.ok(signedInFrom > 0);
  walk(stack.slice(signedInFrom), 'app');
  assert.deepEqual(undeclared, []);
});

test('every API route needs a token', async () => {
  for (const path of ['/api/users', '/api/roles', '/api/platform/schools', '/api/school', '/api/audit', '/api/dashboard/overview', '/api/nope']) {
    expectFailure(await api('get', path), 401, 'UNAUTHENTICATED');
  }
});

test('removed template endpoints are gone', async () => {
  for (const path of ['/sync-database', '/sync-and-migration', '/api/auth/register', '/api/auth/reset_password', '/api/auth/verify_email', '/api/clients', '/api/companies']) {
    assert.equal((await api('post', path, root).send({})).status, 404, path);
  }
});

test('responses carry a request id, and unknown origins get no CORS access', async () => {
  const res = await api('get', '/api/branding/public');
  assert.match(res.headers['x-request-id'], /^[0-9a-f-]{36}$/);
  const other = await request(app).get('/api/branding/public').set('Origin', 'https://evil.example');
  assert.equal(other.headers['access-control-allow-origin'], undefined);
});

test('seeding again changes nothing and never resets the admin', async () => {
  const where = { username: 'admin', record_client_id: 1 };
  const before = await User.findOne({ where });
  const grants = await RolePermission.count();
  await seedAll();
  assert.equal((await User.findOne({ where })).password, before.password);
  assert.equal(await RolePermission.count(), grants);
  assert.equal((await platformLogin('admin', 'First-Admin-Pass-1')).body.user.must_change_password, true);
});

test('roles get the permissions of the specification', async () => {
  const { ROLE_PERMISSIONS } = require('../seeds/permissions');
  const sessions = { school_admin: login('AAA', 'admin'), teacher: login('AAA', 'ahmed'), super_admin: platformLogin('root2') };
  for (const [roleKey, session] of Object.entries(sessions)) {
    const { user } = (await session).body;
    assert.equal(user.role_key, roleKey);
    assert.deepEqual(user.permissions.toSorted(), [...new Set(ROLE_PERMISSIONS[roleKey])].sort(), roleKey);
  }
  assert.ok(!ROLE_PERMISSIONS.super_admin.some((p) => /^(students|fees|grades)\./.test(p)));
  assert.ok(!ROLE_PERMISSIONS.parent.includes('fees.payments.create'));
});
//#endregion

//#region schools
test('a new school comes with its first admin, who must replace the password', async () => {
  const body = {
    code: 'jghs', full_name: 'Jigjiga High', phone: '0915111222',
    admin: { first_name: 'Cabdi', last_name: 'Xasan', username: 'cabdi', phone: '0915111222' },
  };
  const created = await api('post', '/api/platform/schools', root).send(body);
  assert.equal(created.status, 201);
  assert.equal(created.body.code, 'JGHS');
  const school = await Client.findByPk(created.body.id);
  assert.deepEqual([school.phone, school.currency, school.country_code], ['+251915111222', 'ETB', '+251']);

  const session = await login('JGHS', 'cabdi', created.body.temporaryPassword);
  assert.equal(session.body.user.must_change_password, true);
  assert.equal(session.body.user.role_key, 'school_admin');

  expectFailure(await api('post', '/api/platform/schools', root).send(body), 409, 'SCHOOL_CODE_TAKEN');
  const bad = { ...body, code: 'XYZ', admin: { ...body.admin, username: '1 bad' } };
  expectFailure(await api('post', '/api/platform/schools', root).send(bad), 400, 'INVALID_USERNAME');
  assert.equal(await Client.count({ where: { code: 'XYZ' } }), 0);
});

test('suspending a school signs everyone out and says why login fails', async () => {
  const { id } = schools.BBB;
  const session = await login('BBB', 'ahmed');
  expectFailure(await api('post', `/api/platform/schools/${id}/suspend`, root).send({ reason: 'x' }), 400, 'REASON_REQUIRED');
  assert.equal((await api('post', `/api/platform/schools/${id}/suspend`, root).send({ reason: 'Not paid' })).status, 200);

  expectFailure(await api('get', '/api/auth/me', session.body.accessToken), 401, 'UNAUTHENTICATED');
  assert.equal((await refresh(cookieOf(session))).status, 401);
  expectFailure(await login('BBB', 'ahmed'), 403, 'SCHOOL_SUSPENDED');
  expectFailure(await login('BBB', 'ahmed', 'wrong'), 401, 'LOGIN_FAILED');
  assert.equal((await login('AAA', 'ahmed')).status, 200);

  assert.equal((await api('post', `/api/platform/schools/${id}/activate`, root)).status, 200);
  assert.equal((await login('BBB', 'ahmed')).status, 200);
  const log = await AuditLog.findOne({ where: { action: 'school.suspend' } });
  assert.deepEqual([log.entity_id, log.new_value], [id, { reason: 'Not paid' }]);
});

test('the platform sees school totals and resets only administrators', async () => {
  const { id, teacher } = schools.BBB;
  const bbbAdmin = schools.BBB.admin;
  const { body } = await api('get', `/api/platform/schools/${id}`, root);
  assert.deepEqual([body.users, body.admins.map((a) => a.id)], [2, [bbbAdmin.id]]);
  const list = await api('get', '/api/platform/schools', root);
  assert.ok(!list.body.some((school) => school.id === 1));

  const reset = (userId) => api('post', `/api/platform/schools/${id}/reset-admin-password`, root).send({ userId });
  expectFailure(await reset(teacher.id), 404, 'NOT_FOUND');
  expectFailure(await reset(schools.AAA.admin.id), 404, 'NOT_FOUND');
  const { temporaryPassword } = (await reset(bbbAdmin.id)).body;
  assert.equal((await login('BBB', 'admin', temporaryPassword)).body.user.must_change_password, true);

  for (const path of ['/api/platform/schools/1', '/api/platform/schools/99999']) {
    expectFailure(await api('get', path, root), 404, 'NOT_FOUND');
  }
});

test('a school admin edits their own school but not its code, currency or status', async () => {
  const input = { full_name: 'Dugsiga A', code: 'HACK', currency: 'USD', status: 'suspended', id: schools.BBB.id };
  assert.equal((await api('patch', '/api/school', admin).send(input)).status, 200);
  const { body } = await api('get', '/api/school', admin);
  assert.deepEqual([body.id, body.full_name, body.code, body.currency, body.status], [schools.AAA.id, 'Dugsiga A', 'AAA', 'ETB', 'active']);
  assert.notEqual((await Client.findByPk(schools.BBB.id)).full_name, 'Dugsiga A');
  expectFailure(await api('get', '/api/platform/schools', admin), 403, 'FORBIDDEN');
});
//#endregion

//#region isolation: school A tries everything on school B
test("another school's records do not exist", async () => {
  const victim = schools.BBB.teacher;
  const before = (await User.findByPk(victim.id)).toJSON();
  const attempts = [
    api('get', `/api/users/${victim.id}`, admin),
    api('put', '/api/users', admin).send({ id: victim.id, first_name: 'Hacked' }),
    api('post', `/api/users/${victim.id}/deactivate`, admin),
    api('post', `/api/users/${victim.id}/reset-password`, admin),
  ];
  for (const attempt of attempts) expectFailure(await attempt, 404, 'NOT_FOUND');
  assert.deepEqual((await User.findByPk(victim.id)).toJSON(), before);

  const theirRole = await Role.create({ role: 'Guard', record_client_id: schools.BBB.id });
  expectFailure(await api('put', '/api/roles', admin).send({ id: theirRole.id, role: 'X' }), 404, 'NOT_FOUND');
  expectFailure(await api('delete', '/api/roles', admin).send({ id: theirRole.id }), 404, 'NOT_FOUND');
  expectFailure(await api('post', '/api/users', admin).send(newUser({ role: theirRole.id })), 404, 'NOT_FOUND');
});

test('lists contain only the own school, also for the platform', async () => {
  const ids = (await api('get', '/api/users', admin)).body.map((u) => u.id);
  const own = (await User.findAll({ where: { record_client_id: schools.AAA.id } })).map((u) => u.id);
  assert.deepEqual(ids.toSorted(), own.toSorted());

  const roles = (await api('get', '/api/roles', admin)).body;
  assert.ok(!roles.some((r) => r.key === 'super_admin' || r.role === 'Guard'));
  assert.ok(!roles.flatMap((r) => r.users).some((u) => !own.includes(u.id)));

  const platformUsers = (await api('get', '/api/users', root)).body;
  assert.deepEqual(platformUsers.map((u) => u.role_key), ['super_admin', 'super_admin']);
  expectFailure(await api('get', `/api/users/${schools.AAA.teacher.id}`, root), 404, 'NOT_FOUND');
});

test('scoped: a where clause cannot reach another school', async () => {
  const { Op } = require('sequelize');
  const users = scoped(User, schools.AAA.id);
  const victim = schools.BBB.teacher;
  assert.equal(await users.findByPk(victim.id), null);
  assert.equal(await users.findByPk(undefined), null);
  assert.equal(await users.count({ where: { record_client_id: schools.BBB.id } }), 0);
  const or = await users.findAll({ where: { [Op.or]: [{ id: victim.id }, { username: 'admin' }] } });
  assert.deepEqual(or.map((u) => u.id), [schools.AAA.admin.id]);
  await users.update({ first_name: 'Hacked', record_client_id: schools.BBB.id }, { where: { id: victim.id } });
  assert.equal(await users.destroy({ where: { id: victim.id } }), 0);
  await victim.reload();
  assert.equal(victim.first_name, 'ahmed');
});
//#endregion

//#region users and roles
test('an admin creates staff with a temporary password, in their own school only', async () => {
  const created = await api('post', '/api/users', admin).send(newUser({ record_client_id: schools.BBB.id, password: 'ignored' }));
  assert.equal(created.status, 201);
  const user = await User.findByPk(created.body.id);
  assert.deepEqual([user.record_client_id, user.must_change_password], [schools.AAA.id, true]);
  assert.equal((await login('AAA', 'hodan', created.body.temporaryPassword)).status, 200);

  const create = (extra) => api('post', '/api/users', admin).send(newUser(extra));
  expectFailure(await create(), 409, 'USERNAME_TAKEN');
  expectFailure(await create({ username: 'other', phone: '0915000001' }), 409, 'PHONE_TAKEN');
  expectFailure(await create({ username: 'other', phone: '12' }), 400, 'INVALID_PHONE');
  expectFailure(await create({ username: 'other', first_name: ' ' }), 400, 'REQUIRED');
  // Two people without a phone or email are fine.
  assert.equal((await create({ username: 'other', phone: '', email: '' })).status, 201);
});

test('nobody in a school can reach platform rights', async () => {
  const create = (extra) => api('post', '/api/users', admin).send(newUser({ username: 'climber', ...extra }));
  expectFailure(await create({ role: ROLE_IDS.super_admin }), 404, 'NOT_FOUND');
  expectFailure(await create({ permissions: '17' }), 403, 'FORBIDDEN');
  const { teacher } = schools.AAA;
  expectFailure(await api('put', '/api/users', admin).send({ id: teacher.id, role: ROLE_IDS.super_admin }), 404, 'NOT_FOUND');
  expectFailure(await api('put', '/api/users', admin).send({ id: teacher.id, permissions: '18' }), 403, 'FORBIDDEN');
  assert.equal(await User.count({ where: { username: 'climber' } }), 0);
});

test('a user cannot change their own role or school, or lock themselves out', async () => {
  const teacher = await tokenFor('AAA', 'ahmed');
  await api('put', '/api/users/profile', teacher).send({ first_name: 'New', role: 2, role_id: 2, record_client_id: 1, active: false });
  const { first_name, role_id, record_client_id, active } = await User.findByPk(schools.AAA.teacher.id);
  assert.deepEqual([first_name, role_id, record_client_id, active], ['New', ROLE_IDS.teacher, schools.AAA.id, true]);
  expectFailure(await api('put', '/api/users', teacher).send({ id: schools.AAA.teacher.id, role: 2 }), 403, 'FORBIDDEN');

  const { id } = schools.AAA.admin;
  expectFailure(await api('put', '/api/users', admin).send({ id, role: ROLE_IDS.teacher }), 409, 'OWN_ACCOUNT');
  expectFailure(await api('post', `/api/users/${id}/deactivate`, admin), 409, 'OWN_ACCOUNT');
});

test('staff who manage users cannot reach beyond their own rights', async () => {
  const role = await api('post', '/api/roles', admin).send({ role: 'HR', permissions: [2, 3, 4, 5, 7, 8, 10] });
  await createUser(schools.AAA.id, 'hr', 'teacher', { role_id: role.body.id });
  const hr = await tokenFor('AAA', 'hr');

  expectFailure(await api('post', `/api/users/${schools.AAA.admin.id}/reset-password`, hr), 403, 'FORBIDDEN');
  expectFailure(await api('post', '/api/users', hr).send(newUser({ username: 'boss', role: ROLE_IDS.school_admin })), 403, 'FORBIDDEN');
  expectFailure(await api('put', '/api/roles', hr).send({ id: role.body.id, permissions: [2, 126] }), 403, 'FORBIDDEN');
  assert.equal((await api('post', '/api/users', hr).send(newUser({ username: 'assistant', role: role.body.id }))).status, 201);
});

test('a school manages only its own custom roles', async () => {
  expectFailure(await api('put', '/api/roles', admin).send({ id: ROLE_IDS.teacher, role: 'X' }), 409, 'SYSTEM_ROLE');

  const created = await api('post', '/api/roles', admin).send({ role: 'Librarian', record_client_id: schools.BBB.id, permissions: [110] });
  const role = await Role.findByPk(created.body.id);
  assert.equal(role.record_client_id, schools.AAA.id);
  expectFailure(await api('put', '/api/roles', admin).send({ id: role.id, permissions: [17] }), 403, 'FORBIDDEN');
  assert.equal((await api('put', '/api/roles', admin).send({ id: role.id, permissions: [110, 115] })).status, 200);
  assert.equal(await RolePermission.count({ where: { role_id: role.id } }), 2);

  const member = await createUser(schools.AAA.id, 'member', 'teacher', { role_id: role.id });
  expectFailure(await api('delete', '/api/roles', admin).send({ id: role.id }), 409, 'ROLE_IN_USE');
  await User.update({ role_id: ROLE_IDS.teacher }, { where: { id: member.id } });
  assert.equal((await api('delete', '/api/roles', admin).send({ id: role.id })).status, 200);

  const all = (await api('get', '/api/roles/permissions', admin)).body.flatMap((c) => c.permissions.map((p) => p.permission));
  assert.ok(all.includes('students.view') && !all.some((name) => name.startsWith('platform.')));
});

test('each school has its own look, and only known settings are kept', async () => {
  const look = (await api('get', '/api/branding', admin)).body;
  const changed = { ...look, appName: 'Dugsiga A', evil: 'x', colors: { ...look.colors, light: { ...look.colors.light, primary: '#112233' } } };
  const saved = await api('put', '/api/branding', admin).send(changed);
  assert.equal(saved.status, 200);
  assert.deepEqual([saved.body.branding.appName, saved.body.branding.evil], ['Dugsiga A', undefined]);
  assert.equal((await login('AAA', 'admin')).body.branding.colors.light.primary, '#112233');
  assert.equal((await login('BBB', 'ahmed')).body.branding.appName, 'SOMclass');
  // Visitors cannot ask for a school's look.
  const visitor = await api('get', `/api/branding/public?client_id=${schools.AAA.id}`);
  assert.equal(visitor.body.appName, 'SOMclass');
  expectFailure(await api('put', '/api/branding', admin).send({ ...look, radius: 'huge' }), 400, 'VALIDATION_ERROR');
});

test('photos are checked by content', async () => {
  const send = (content, name) => api('put', '/api/users/profile', admin).attach('file', content, name);
  expectFailure(await send(Buffer.from('<script>alert(1)</script>'), 'photo.png'), 400, 'INVALID_IMAGE');
  expectFailure(await send(Buffer.concat([PNG.subarray(0, 8), Buffer.alloc(32)]), 'photo.png'), 400, 'INVALID_IMAGE');
  const { body } = await send(PNG, '../../evil.html');
  assert.match(body.user.img_url, /\/uploads\/users\/profile\/\d+--[0-9a-f-]{36}\.webp$/);
  // Leave no test file behind
  const { deleteObject } = require('../utils/r2Storage');
  await deleteObject(new URL(body.user.img_url).pathname);
});
//#endregion

//#region audit
test('the audit log records who did what, without secrets, and only for the own school', async () => {
  const { body } = await api('get', '/api/audit?pageSize=100', admin);
  const actions = new Set(body.data.map((row) => row.action));
  for (const action of ['auth.login.success', 'user.create', 'role.create', 'role.permissions.change', 'settings.change']) {
    assert.ok(actions.has(action), action);
  }
  assert.ok(body.data.every((row) => row.record_client_id === schools.AAA.id));
  assert.ok(!/\$2b\$|temporaryPassword|First-Admin/.test(JSON.stringify(body)));

  assert.ok(body.data.filter((row) => row.action.startsWith('user.')).every((row) => row.target));

  const filtered = await api('get', '/api/audit?action=role&pageSize=2', admin);
  assert.ok(filtered.body.data.length === 2 && filtered.body.data.every((row) => row.action.startsWith('role.')));
  assert.ok(filtered.body.meta.total > 2);

  const platform = (await api('get', '/api/audit?action=school', root)).body.data;
  assert.ok(platform.length && platform.every((row) => row.record_client_id === 1));
  expectFailure(await api('get', '/api/audit', await tokenFor('AAA', 'ahmed')), 403, 'FORBIDDEN');
});

test('audit records cannot be changed', async () => {
  await assert.rejects(AuditLog.update({ action: 'x' }, { where: { id: 1 } }), /append-only/);
  await assert.rejects(AuditLog.destroy({ where: { id: 1 } }), /append-only/);
});
//#endregion
