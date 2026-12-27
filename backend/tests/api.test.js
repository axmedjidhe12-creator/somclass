const {
  app, db, api, login, platformLogin, cookieOf, refresh, tokenFor,
  resetDatabase, seedAll, createSchools, createUser, PNG,
} = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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

test('nobody can leave files or large texts here without signing in', async () => {
  const uploads = path.join(__dirname, '..', 'files');
  const stored = () => fs.readdirSync(uploads, { recursive: true }).length;
  const before = stored();
  for (const target of ['/api/users', '/api/students', '/api/auth/login', '/api/client-errors', '/api/nope']) {
    const res = await api('post', target).field('schoolCode', 'AAA').attach('a', PNG, 'a.png').attach('b', PNG, 'b.png');
    assert.ok([204, 400, 401].includes(res.status), `${target}: ${res.status}`);
  }
  assert.equal(stored(), before);
  assert.equal((await api('post', '/api/auth/login').send({ identifier: 'x'.repeat(60_000) })).status, 413);
});

test('a program that sends no Origin needs a token like everyone else', async () => {
  expectFailure(await request(app).get('/api/users'), 401, 'UNAUTHENTICATED');
  assert.equal((await request(app).get('/api/users').set('Authorization', `Bearer ${admin}`)).status, 200);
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

test('roles get their permissions; on the platform only the platform ones apply', async () => {
  const { ROLE_PERMISSIONS, PLATFORM_SCOPE, allPermissions } = require('../seeds/permissions');
  const expected = { school_admin: ROLE_PERMISSIONS.school_admin, teacher: ROLE_PERMISSIONS.teacher, super_admin: PLATFORM_SCOPE };
  const sessions = { school_admin: login('AAA', 'admin'), teacher: login('AAA', 'ahmed'), super_admin: platformLogin('root2') };
  for (const [roleKey, session] of Object.entries(sessions)) {
    const { user } = (await session).body;
    assert.equal(user.role_key, roleKey);
    assert.deepEqual(user.permissions.toSorted(), [...new Set(expected[roleKey])].sort(), roleKey);
  }
  // The Super Admin holds everything but what marks a parent's or student's own account.
  const ownOnly = ['self.children.view', 'self.records.view'];
  assert.ok(!ROLE_PERMISSIONS.school_admin.some((p) => ['Add Role', 'Edit Role', 'Delete Role'].includes(p)));
  assert.deepEqual(ROLE_PERMISSIONS.super_admin.toSorted(), allPermissions.filter((p) => !ownOnly.includes(p)).sort());
  assert.ok(ROLE_PERMISSIONS.school_admin.every((p) => ROLE_PERMISSIONS.super_admin.includes(p)));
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

test('the Super Admin enters any school and works in it as its administrator would', async () => {
  const { id } = schools.AAA;
  const inAAA = (method, path) => api(method, path, root).set('X-School-Id', String(id));

  // On the platform there are no school records to work on.
  expectFailure(await api('get', '/api/academic-years', root), 403, 'FORBIDDEN');

  const entered = await api('post', `/api/platform/schools/${id}/enter`, root);
  assert.equal(entered.status, 200);
  const { user } = entered.body;
  assert.deepEqual([user.school.code, user.entered_school, user.role_key], ['AAA', true, 'super_admin']);
  assert.ok(user.permissions.includes('students.manage') && user.permissions.includes('fees.payments.create'));
  assert.ok(!user.permissions.includes('platform.schools.view'));
  const log = await AuditLog.findOne({ where: { action: 'school.enter' }, order: [['id', 'DESC']] });
  assert.deepEqual([log.record_client_id, log.entity_id], [id, id]);

  // Inside, everything is that school's, and nothing of the platform's.
  const users = (await inAAA('get', '/api/users')).body.map((u) => u.id);
  const own = (await User.findAll({ where: { record_client_id: id } })).map((u) => u.id);
  assert.deepEqual(users.toSorted(), own.toSorted());
  assert.equal((await inAAA('get', '/api/academic-years')).status, 200);
  const created = await inAAA('post', '/api/users').send(newUser({ username: 'sahra' }));
  assert.equal(created.status, 201);
  assert.equal((await User.findByPk(created.body.id)).record_client_id, id);
  expectFailure(await inAAA('post', '/api/users').send(newUser({ username: 'sahra2', role: ROLE_IDS.super_admin })), 404, 'NOT_FOUND');
  expectFailure(await inAAA('get', '/api/platform/schools'), 403, 'FORBIDDEN');
  expectFailure(await inAAA('post', `/api/platform/schools/${schools.BBB.id}/enter`), 403, 'FORBIDDEN');
  assert.equal((await inAAA('get', '/api/dashboard/overview')).body.scope, 'school');

  // The platform is not a school to enter, and unknown schools do not exist.
  for (const school of ['1', '99999', 'abc']) {
    expectFailure(await api('get', '/api/users', root).set('X-School-Id', school), 404, 'NOT_FOUND');
  }
  expectFailure(await api('post', '/api/platform/schools/1/enter', root), 404, 'NOT_FOUND');
});

test('a Super Admin stays in the school after a reload, and signs in on the platform', async () => {
  const signedIn = await platformLogin('root2').set('X-School-Id', String(schools.AAA.id));
  assert.deepEqual([signedIn.body.user.school, signedIn.body.user.entered_school], [null, false]);

  const kept = await refresh(cookieOf(signedIn)).set('X-School-Id', String(schools.AAA.id));
  assert.deepEqual([kept.body.user.school.code, kept.body.user.entered_school], ['AAA', true]);
  // A school that is gone sends them back to the platform.
  const gone = await refresh(cookieOf(kept)).set('X-School-Id', '99999');
  assert.deepEqual([gone.body.user.school, gone.body.user.entered_school], [null, false]);
});

test('nobody else can enter a school', async () => {
  const theirs = (await api('get', '/api/users', admin).set('X-School-Id', String(schools.BBB.id))).body;
  const own = (await User.findAll({ where: { record_client_id: schools.AAA.id } })).map((u) => u.id);
  assert.deepEqual(theirs.map((u) => u.id).toSorted(), own.toSorted());
  expectFailure(await api('post', `/api/platform/schools/${schools.BBB.id}/enter`, admin), 403, 'FORBIDDEN');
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
  // Only the Super Admin changes roles, and inside school A, B's are not there.
  const rootInAAA = (method) => api(method, '/api/roles', root).set('X-School-Id', String(schools.AAA.id));
  expectFailure(await rootInAAA('put').send({ id: theirRole.id, role: 'X' }), 404, 'NOT_FOUND');
  expectFailure(await rootInAAA('delete').send({ id: theirRole.id }), 404, 'NOT_FOUND');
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
  const role = await api('post', '/api/roles', root).send({ role: 'HR', permissions: [2, 3, 4, 5, 10] });
  assert.equal(role.status, 201);
  await createUser(schools.AAA.id, 'hr', 'teacher', { role_id: role.body.id });
  const hr = await tokenFor('AAA', 'hr');

  expectFailure(await api('post', `/api/users/${schools.AAA.admin.id}/reset-password`, hr), 403, 'BEYOND_OWN_RIGHTS');
  expectFailure(await api('post', '/api/users', hr).send(newUser({ username: 'boss', role: ROLE_IDS.school_admin })), 403, 'BEYOND_OWN_RIGHTS');
  expectFailure(await api('put', '/api/roles', hr).send({ id: role.body.id, permissions: [2, 126] }), 403, 'FORBIDDEN');
  assert.equal((await api('post', '/api/users', hr).send(newUser({ username: 'assistant', role: role.body.id }))).status, 201);
});

test('only the Super Admin shapes roles, and a change reaches every school', async () => {
  // A school sees the roles but changes none, and gives no one rights beyond their role.
  expectFailure(await api('post', '/api/roles', admin).send({ role: 'Librarian', permissions: [110] }), 403, 'FORBIDDEN');
  expectFailure(await api('put', '/api/roles', admin).send({ id: ROLE_IDS.teacher, permissions: [110] }), 403, 'FORBIDDEN');
  expectFailure(await api('delete', '/api/roles', admin).send({ id: ROLE_IDS.teacher }), 403, 'FORBIDDEN');
  expectFailure(await api('post', '/api/users', admin).send(newUser({ username: 'extra', permissions: '110' })), 403, 'FORBIDDEN');
  const seen = (await api('get', '/api/roles', admin)).body;
  assert.ok(seen.length && seen.every((r) => !r.editable));

  // On the platform the Super Admin sees every role and changes all but their own.
  const byKey = Object.fromEntries((await api('get', '/api/roles', root)).body.filter((r) => r.key).map((r) => [r.key, r]));
  assert.ok(byKey.school_admin.editable && byKey.teacher.editable && !byKey.super_admin.editable);
  assert.ok(byKey.teacher.user_count >= 2, 'teachers of both schools');
  expectFailure(await api('put', '/api/roles', root).send({ id: ROLE_IDS.super_admin, permissions: [] }), 409, 'SYSTEM_ROLE');
  expectFailure(await api('delete', '/api/roles', root).send({ id: ROLE_IDS.teacher }), 409, 'SYSTEM_ROLE');

  // A built-in role changed reaches every school, keeps its name, and seeding does not undo it.
  const original = (await RolePermission.findAll({ where: { role_id: ROLE_IDS.teacher } })).map((r) => r.permission_id);
  const MESSAGES_SEND = 150;
  const INVOICES_VIEW = 123;
  const changed = [...original.filter((id) => id !== MESSAGES_SEND), INVOICES_VIEW];
  assert.equal((await api('put', '/api/roles', root).send({ id: ROLE_IDS.teacher, role: 'X', permissions: changed })).status, 200);
  for (const code of ['AAA', 'BBB']) {
    const { permissions } = (await login(code, 'ahmed')).body.user;
    assert.ok(permissions.includes('fees.invoices.view') && !permissions.includes('messages.send'), code);
  }
  // An old grant of Edit Role to the School Admin is taken back by seeding.
  const EDIT_ROLE = 8;
  // So is a platform permission given to it by mistake.
  const SCHOOLS_VIEW = 16;
  await RolePermission.create({ role_id: ROLE_IDS.school_admin, permission_id: EDIT_ROLE, system: 1 });
  await RolePermission.create({ role_id: ROLE_IDS.school_admin, permission_id: SCHOOLS_VIEW, system: 1 });
  await seedAll();
  const taken = { role_id: ROLE_IDS.school_admin, permission_id: [EDIT_ROLE, SCHOOLS_VIEW] };
  assert.equal(await RolePermission.count({ where: taken }), 0);
  assert.equal(await RolePermission.count({ where: { role_id: ROLE_IDS.super_admin, permission_id: [EDIT_ROLE, SCHOOLS_VIEW] } }), 2);
  const held = (await RolePermission.findAll({ where: { role_id: ROLE_IDS.teacher } })).map((r) => r.permission_id);
  assert.deepEqual(held.toSorted(), changed.toSorted());
  assert.equal((await Role.findByPk(ROLE_IDS.teacher)).role, 'Teacher');
  assert.equal((await api('put', '/api/roles', root).send({ id: ROLE_IDS.teacher, permissions: original })).status, 200);

  // Platform permissions never go to a role of the schools.
  expectFailure(await api('put', '/api/roles', root).send({ id: ROLE_IDS.school_admin, permissions: [17] }), 403, 'PLATFORM_RIGHTS');
  expectFailure(await api('post', '/api/roles', root).send({ role: 'Inspector', permissions: [16] }), 403, 'PLATFORM_RIGHTS');

  // Without the fee rights of the Accountant, the School Admin cannot give that role.
  const adminRole = (await RolePermission.findAll({ where: { role_id: ROLE_IDS.school_admin } })).map((r) => r.permission_id);
  const FEES_VIEW = 120;
  assert.equal((await api('put', '/api/roles', root).send({ id: ROLE_IDS.school_admin, permissions: adminRole.filter((id) => id !== FEES_VIEW) })).status, 200);
  const accountant = await api('post', '/api/users', admin).send(newUser({ username: 'cashier', role: ROLE_IDS.accountant }));
  expectFailure(accountant, 403, 'BEYOND_OWN_RIGHTS');
  assert.equal((await api('put', '/api/roles', root).send({ id: ROLE_IDS.school_admin, permissions: adminRole })).status, 200);
  assert.equal((await api('post', '/api/users', admin).send(newUser({ username: 'cashier', role: ROLE_IDS.accountant }))).status, 201);

  // A role made on the platform is shared by every school.
  const created = await api('post', '/api/roles', root).send({ role: 'Librarian', permissions: [110] });
  const role = await Role.findByPk(created.body.id);
  assert.equal(role.record_client_id, null);
  assert.ok((await api('get', '/api/roles', admin)).body.some((r) => r.id === role.id && r.shared));
  const member = await createUser(schools.BBB.id, 'member', 'teacher', { role_id: role.id });
  expectFailure(await api('delete', '/api/roles', root).send({ id: role.id }), 409, 'ROLE_IN_USE');
  await User.update({ role_id: ROLE_IDS.teacher }, { where: { id: member.id } });
  assert.equal((await api('delete', '/api/roles', root).send({ id: role.id })).status, 200);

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
  const url = new URL(body.user.img_url);
  assert.match(url.pathname, /^\/uploads\/users\/profile\/\d+--[0-9a-f-]{36}\.webp$/);
  assert.equal(await api('put', '/api/users/profile', admin).attach('file', Buffer.alloc(3 * 1024 * 1024), 'big.png').then((res) => res.body.code), 'INVALID_IMAGE');

  // The link opens the photo, but not without its signature, with another one, or for another photo
  const open = (path) => request(app).get(path);
  const photo = await open(url.pathname + url.search);
  assert.deepEqual([photo.status, photo.type, photo.headers['cache-control']], [200, 'image/webp', 'private, max-age=3600']);
  const later = Number(url.searchParams.get('expires')) + 3600;
  for (const path of [
    url.pathname,
    `${url.pathname}?expires=${later}&signature=${url.searchParams.get('signature')}`,
    `${url.pathname}?expires=${later}&signature=x&signature=y`,
    url.pathname.replace(/\d+--/, '1--') + url.search,
    `/uploads/users/profile/..%2F..%2F..%2F..%2Fpackage.json${url.search}`,
  ]) {
    expectFailure(await open(path), 403, 'FORBIDDEN');
  }
  // Leave no test file behind
  const { deleteObject } = require('../utils/r2Storage');
  await deleteObject(url.pathname);
  assert.equal((await open(url.pathname + url.search)).status, 404);
});
//#endregion

//#region audit
test('the audit log records who did what, without secrets, and only for the own school', async () => {
  const { body } = await api('get', '/api/audit?pageSize=100', admin);
  const actions = new Set(body.data.map((row) => row.action));
  for (const action of ['auth.login.success', 'user.create', 'school.enter', 'settings.change']) {
    assert.ok(actions.has(action), action);
  }
  assert.ok(body.data.every((row) => row.record_client_id === schools.AAA.id));
  assert.ok(!/\$2b\$|temporaryPassword|First-Admin/.test(JSON.stringify(body)));

  assert.ok(body.data.filter((row) => row.action.startsWith('user.')).every((row) => row.target));

  // Roles are changed on the platform, so they are in its log.
  const filtered = await api('get', '/api/audit?action=role&pageSize=2', root);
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
