const { db, api, tokenFor, resetDatabase, createSchools, createUser } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const AcademicYear = require('../models/AcademicYear');
const AuditLog = require('../models/AuditLog');

let schools;
let admin;
let otherAdmin;
before(async () => {
  await resetDatabase();
  schools = await createSchools();
  admin = await tokenFor('AAA', 'admin');
  otherAdmin = await tokenFor('BBB', 'admin');
});
after(() => db.close());

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};
const yearBody = (start, extra) => ({
  name: `${start}/${start + 1}`,
  start_date: `${start}-09-01`,
  end_date: `${start + 1}-06-30`,
  terms: [
    { name: 'Term 2', start_date: `${start + 1}-02-01`, end_date: `${start + 1}-06-30` },
    { name: 'Term 1', start_date: `${start}-09-01`, end_date: `${start + 1}-01-31` },
  ],
  ...extra,
});
const years = async (token = admin) => ok(await api('get', '/api/academic-years', token));

let first;
let second;

test('the first academic year becomes active, with its terms in order', async () => {
  first = ok(await api('post', '/api/academic-years', admin).send(yearBody(2025)), 201).id;
  second = ok(await api('post', '/api/academic-years', admin).send(yearBody(2026)), 201).id;
  const [newer, older] = await years();
  assert.deepEqual([newer.id, newer.is_active, older.id, older.is_active], [second, false, first, true]);
  assert.deepEqual(older.terms.map(({ name, sequence }) => [name, sequence]), [['Term 1', 1], ['Term 2', 2]]);
  assert.equal(older.terms.filter((term) => term.is_current).length, 1);
  assert.equal(newer.terms.filter((term) => term.is_current).length, 0);
});

test('years and terms with impossible dates are refused', async () => {
  const post = (body) => api('post', '/api/academic-years', admin).send(body);
  expectFailure(await post(yearBody(2030, { end_date: '2030-01-01' })), 400, 'INVALID_DATES');
  expectFailure(await post(yearBody(2030, { start_date: 'x' })), 400, 'REQUIRED');
  expectFailure(await post(yearBody(2025)), 409, 'NAME_TAKEN');
  const term = (start_date, end_date) => ({ name: 'T', start_date, end_date });
  expectFailure(await post(yearBody(2030, { terms: [term('2029-09-01', '2030-12-01')] })), 409, 'TERM_OUTSIDE_YEAR');
  const overlapping = [term('2030-09-01', '2030-12-01'), term('2030-12-01', '2031-02-01')];
  expectFailure(await post(yearBody(2030, { terms: overlapping })), 409, 'TERMS_OVERLAP');
  assert.equal((await years()).length, 2);
});

test('only one year is active and one term current, also in the database', async () => {
  ok(await api('post', `/api/academic-years/${second}/activate`, admin));
  let [newer, older] = await years();
  assert.deepEqual([newer.is_active, older.is_active], [true, false]);
  assert.equal(older.terms.some((term) => term.is_current), false);
  await assert.rejects(AcademicYear.update({ is_active: true }, { where: { id: first } }), {
    name: 'SequelizeUniqueConstraintError',
  });

  expectFailure(await api('post', `/api/terms/${older.terms[0].id}/set-current`, admin), 409, 'YEAR_NOT_ACTIVE');
  ok(await api('post', `/api/terms/${newer.terms[1].id}/set-current`, admin));
  [newer] = await years();
  assert.deepEqual(newer.terms.map((term) => term.is_current), [false, true]);
  expectFailure(await api('delete', `/api/terms/${newer.terms[1].id}`, admin), 409, 'TERM_IS_CURRENT');
  expectFailure(await api('delete', `/api/academic-years/${second}`, admin), 409, 'YEAR_IS_ACTIVE');
});

let subject;
let eightA;

test('classes get a name, a teacher who can teach, and subjects', async () => {
  const post = (body) => api('post', '/api/classes', admin).send({ academic_year_id: first, grade_level: 8, ...body });
  const accountant = await createUser(schools.AAA.id, 'money', 'accountant');
  expectFailure(await post({ section: 'A', class_teacher_id: accountant.id }), 409, 'INVALID_TEACHER');
  expectFailure(await post({ section: 'A', class_teacher_id: schools.BBB.teacher.id }), 409, 'INVALID_TEACHER');
  eightA = ok(await post({ section: 'A', class_teacher_id: schools.AAA.teacher.id, capacity: '' }), 201).id;
  expectFailure(await post({ section: 'A' }), 409, 'NAME_TAKEN');
  ok(await post({ grade_level: 0 }), 201);

  subject = ok(await api('post', '/api/subjects', admin).send({ code: 'mat', name: 'Xisaab' }), 201).id;
  expectFailure(await api('post', '/api/subjects', admin).send({ code: 'MAT', name: 'Other' }), 409, 'CODE_TAKEN');
  ok(await api('post', `/api/classes/${eightA}/subjects`, admin).send({ subject_ids: [subject, subject] }), 201);
  ok(await api('post', `/api/classes/${eightA}/subjects`, admin).send({ subject_ids: [subject] }), 201);

  let detail = ok(await api('get', `/api/classes/${eightA}`, admin));
  assert.deepEqual([detail.name, detail.class_teacher, detail.class_subjects.length], ['8A', 'ahmed Test', 1]);
  const assigned = detail.class_subjects[0].id;
  ok(await api('patch', `/api/class-subjects/${assigned}`, admin).send({ teacher_id: schools.AAA.teacher.id }));
  detail = ok(await api('get', `/api/classes/${eightA}`, admin));
  assert.equal(detail.class_subjects[0].teacher, 'ahmed Test');

  const list = ok(await api('get', `/api/classes?yearId=${first}`, admin));
  assert.deepEqual(list.map(({ name, subjects }) => [name, subjects]), [['KG', 0], ['8A', 1]]);
  expectFailure(await api('delete', `/api/subjects/${subject}`, admin), 409, 'RECORD_IN_USE');
  expectFailure(await api('delete', `/api/academic-years/${first}`, admin), 409, 'RECORD_IN_USE');
  assert.equal((await years())[1].terms.length, 2, 'a refused delete removes nothing');
});

test('the structure of a year can be copied to the next, once', async () => {
  const copy = () => api('post', `/api/academic-years/${second}/copy-structure`, admin).send({ from_year_id: first });
  assert.equal(ok(await copy()).classes, 2);
  assert.equal(ok(await copy()).classes, 0);
  const copied = ok(await api('get', '/api/classes', admin)).find(({ name }) => name === '8A');
  const detail = ok(await api('get', `/api/classes/${copied.id}`, admin));
  assert.deepEqual([detail.class_teacher, detail.class_subjects[0].teacher], ['ahmed Test', 'ahmed Test']);
});

test('a teacher sees only their own classes and changes nothing', async () => {
  const teacher = await tokenFor('AAA', 'ahmed');
  const nine = ok(
    await api('post', '/api/classes', admin).send({ academic_year_id: second, grade_level: 9, section: 'B' }),
    201
  ).id;
  assert.deepEqual(ok(await api('get', '/api/classes', teacher)).map(({ name }) => name), ['8A']);
  expectFailure(await api('get', `/api/classes/${nine}`, teacher), 404, 'NOT_FOUND');
  const body = { academic_year_id: second, grade_level: 1 };
  expectFailure(await api('post', '/api/classes', teacher).send(body), 403, 'FORBIDDEN');
});

test('another school cannot see or touch any of it', async () => {
  assert.deepEqual(await years(otherAdmin), []);
  assert.deepEqual(ok(await api('get', '/api/classes', otherAdmin)), []);
  assert.deepEqual(ok(await api('get', `/api/classes?yearId=${first}`, otherAdmin)), []);
  assert.deepEqual(ok(await api('get', '/api/subjects', otherAdmin)), []);

  const term = (await years())[0].terms[0].id;
  const row = ok(await api('get', `/api/classes/${eightA}`, admin)).class_subjects[0].id;
  const year = { name: '2026/2027', start_date: '2026-09-01', end_date: '2027-06-30' };
  const attempts = [
    ['patch', `/api/academic-years/${first}`, year],
    ['post', `/api/academic-years/${first}/activate`],
    ['post', `/api/academic-years/${first}/terms`, { name: 'X', start_date: '2025-09-01', end_date: '2025-09-02' }],
    ['delete', `/api/academic-years/${first}`],
    ['post', `/api/terms/${term}/set-current`],
    ['delete', `/api/terms/${term}`],
    ['get', `/api/classes/${eightA}`],
    ['post', '/api/classes', { academic_year_id: first, grade_level: 1 }],
    ['patch', `/api/classes/${eightA}`, { grade_level: 1 }],
    ['delete', `/api/classes/${eightA}`],
    ['post', `/api/classes/${eightA}/subjects`, { subject_ids: [subject] }],
    ['patch', `/api/class-subjects/${row}`, { teacher_id: null }],
    ['delete', `/api/class-subjects/${row}`],
    ['patch', `/api/subjects/${subject}`, { name: 'Hacked' }],
    ['delete', `/api/subjects/${subject}`],
  ];
  for (const [method, path, body] of attempts) {
    const res = await api(method, path, otherAdmin).send(body);
    assert.equal(res.status, 404, `${method} ${path}: ${res.status}`);
  }
  const mine = ok(
    await api('post', '/api/academic-years', otherAdmin).send(yearBody(2025)),
    201
  ).id;
  const copy = api('post', `/api/academic-years/${mine}/copy-structure`, otherAdmin).send({ from_year_id: first });
  expectFailure(await copy, 404, 'NOT_FOUND');
});

test('changes are in the audit log with the name of what changed', async () => {
  const { data } = ok(await api('get', '/api/audit?action=academic&pageSize=100', admin));
  const copied = data.find(({ action }) => action === 'academic.year.copy');
  assert.equal(copied.target, '2026/2027');
  for (const action of ['academic.year.activate', 'academic.term.activate', 'academic.assignment.change']) {
    assert.ok(await AuditLog.count({ where: { action, record_client_id: schools.AAA.id } }), action);
  }
});
