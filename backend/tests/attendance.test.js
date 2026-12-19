const { db, api, tokenFor, resetDatabase, createSchools, createUser } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const AttendanceRecord = require('../models/AttendanceRecord');
const AuditLog = require('../models/AuditLog');
const { weekdayOf, countDays } = require('../utils/attendanceHelpers');

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};
const pad = (value) => String(value).padStart(2, '0');
const iso = (day) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
const daysAgo = (count) => {
  const day = new Date();
  day.setDate(day.getDate() - count);
  return iso(day);
};
const TODAY = daysAgo(0);

let admin;
let teacher;
let stranger;
let parent;
let otherAdmin;
let classes;
let students;
const get = async (path, token = admin) => ok(await api('get', path, token));
const sheet = (date = TODAY, token = teacher, classId = classes.A) =>
  api('get', `/api/attendance?classId=${classId}&date=${date}`, token);
const save = (date, statuses, token = teacher, extra = {}) =>
  api('put', '/api/attendance', token).send({
    class_id: classes.A,
    date,
    records: statuses.map((status, index) => ({ student_id: students[index], status })),
    ...extra,
  });

before(async () => {
  await resetDatabase();
  const schools = await createSchools();
  await createUser(schools.AAA.id, 'stranger', 'teacher');
  admin = await tokenFor('AAA', 'admin');
  otherAdmin = await tokenFor('BBB', 'admin');
  teacher = await tokenFor('AAA', 'ahmed');
  stranger = await tokenFor('AAA', 'stranger');

  // Open every day, so these tests also pass on a Saturday
  ok(await api('patch', '/api/school', admin).send({ weekend_days: [] }));
  const year = ok(
    await api('post', '/api/academic-years', admin).send({
      name: 'Now',
      start_date: daysAgo(100),
      end_date: daysAgo(-100),
      terms: [{ name: 'Term 1', start_date: daysAgo(100), end_date: daysAgo(-100) }],
    }),
    201
  );
  classes = {};
  for (const section of ['A', 'B']) {
    const body = { academic_year_id: year.id, grade_level: 8, section };
    if (section === 'A') body.class_teacher_id = schools.AAA.teacher.id;
    classes[section] = ok(await api('post', '/api/classes', admin).send(body), 201).id;
  }
  students = [];
  for (const name of ['Amina', 'Bile', 'Cali']) {
    const body = { full_name: name, gender: 'female', class_id: classes.A, parent_name: `Parent ${name}`, parent_phone: `091500010${students.length}` };
    students.push(ok(await api('post', '/api/students', admin).send(body), 201).id);
  }
  // As if they had been here from the start
  await db.query('UPDATE Enrollments SET start_date = :date', { replacements: { date: daysAgo(100) } });
  const { parents } = await get(`/api/students/${students[1]}`);
  const login = ok(await api('post', `/api/parents/${parents[0].id}/login`, admin));
  const first = await tokenFor('AAA', login.username, login.temporaryPassword);
  ok(
    await api('post', '/api/auth/change-password', first).send({
      currentPassword: login.temporaryPassword,
      newPassword: 'galab-wanaagsan',
    })
  );
  parent = await tokenFor('AAA', login.username);
});
after(() => db.close());

test('weekdays and rates', () => {
  assert.deepEqual(['2026-12-19', '2026-12-20', '2026-12-21'].map(weekdayOf), [6, 7, 1]);
  const day = (status) => ({ status });
  assert.equal(countDays([]).rate, null);
  assert.equal(countDays(['present', 'late', 'absent', 'excused'].map(day)).rate, 50);
});

test('a teacher takes attendance of their own class today, and corrects it', async () => {
  const empty = ok(await sheet());
  assert.deepEqual([empty.taken, empty.refused, empty.students.map(({ status }) => status)], [null, null, [null, null, null]]);

  ok(await save(TODAY, ['present', 'absent', 'late']));
  ok(await save(TODAY, ['present', 'absent', 'excused']));
  const taken = ok(await sheet());
  assert.deepEqual(taken.students.map(({ status }) => status), ['present', 'absent', 'excused']);
  assert.equal(taken.taken.by, 'ahmed Test');
  assert.equal(await AttendanceRecord.count(), 3);
  // Only the parent of the one who is missing
  assert.deepEqual(taken.students.map(({ parent: contact }) => contact?.phone ?? null), [null, '+251915000101', null]);

  const list = await get('/api/attendance/classes', teacher);
  assert.deepEqual(
    list.classes.map(({ name, students: count, taken: done, present, absent }) => [name, count, done, present, absent]),
    [['8A', 3, true, 1, 1]]
  );
  assert.equal((await get('/api/attendance/classes')).classes.length, 2);
});

test('others cannot open or save it', async () => {
  expectFailure(await sheet(TODAY, stranger), 404, 'NOT_FOUND');
  expectFailure(await save(TODAY, ['present'], stranger), 404, 'NOT_FOUND');
  expectFailure(await sheet(TODAY, otherAdmin), 404, 'NOT_FOUND');
  expectFailure(await save(TODAY, ['present'], otherAdmin), 404, 'NOT_FOUND');
  expectFailure(await sheet(TODAY, parent), 403, 'FORBIDDEN');
  expectFailure(await save(TODAY, ['present'], parent), 403, 'FORBIDDEN');
  expectFailure(await api('get', '/api/attendance/reports/class', teacher), 403, 'FORBIDDEN');
});

test('wrong sheets are refused as a whole', async () => {
  expectFailure(await save(daysAgo(-1), ['present']), 400, 'DATE_IN_FUTURE');
  const records = [{ student_id: students[0], status: 'absent' }, { student_id: 99999, status: 'absent' }];
  expectFailure(await save(TODAY, [], teacher, { records }), 409, 'STUDENT_NOT_IN_CLASS');
  assert.equal((await save(TODAY, ['asleep'])).status, 400);
  assert.equal(ok(await sheet()).students[0].status, 'present');
});

test('an earlier day is for the administration, and leaves a trail', async () => {
  const date = daysAgo(2);
  expectFailure(await save(date, ['present', 'present', 'present']), 403, 'ATTENDANCE_DAY_CLOSED');
  assert.equal(ok(await sheet(date)).refused, 'ATTENDANCE_DAY_CLOSED');
  ok(await save(date, ['present', 'present', 'absent'], admin));
  ok(await save(date, ['present', 'absent', 'absent'], admin));
  ok(await save(date, ['present', 'absent', 'absent'], admin));
  const logs = await AuditLog.findAll({ where: { action: 'attendance.edit_past' }, order: [['id', 'ASC']] });
  assert.equal(logs.length, 2);
  const row = (await get('/api/audit?action=attendance')).data[0];
  assert.deepEqual([row.target, row.old_value.attendance, row.new_value.attendance], ['8A', ['Bile: present'], ['Bile: absent']]);
});

test('no school on weekends and holidays, and they never count', async () => {
  const date = daysAgo(3);
  ok(await save(date, ['absent', 'absent', 'absent'], admin));
  const rows = async () => (await get(`/api/attendance/reports/class?from=${daysAgo(10)}&to=${TODAY}`)).rows;
  // Today 1/3, two days ago 1/3, three days ago 0/3
  assert.deepEqual((await rows()).map(({ name, days, rate }) => [name, days, rate]), [['8A', 3, 22]]);

  const holiday = ok(await api('post', '/api/holidays', admin).send({ name: 'Ciid', start_date: date }), 201);
  expectFailure(await save(date, ['present'], admin), 409, 'NOT_A_SCHOOL_DAY');
  assert.deepEqual(ok(await sheet(date)).closed, { type: 'holiday', name: 'Ciid' });
  assert.deepEqual((await rows()).map(({ days, rate }) => [days, rate]), [[2, 33]]);
  expectFailure(await api('delete', `/api/holidays/${holiday.id}`, otherAdmin), 404, 'NOT_FOUND');
  expectFailure(await api('post', '/api/holidays', teacher).send({ name: 'X', start_date: date }), 403, 'FORBIDDEN');
  expectFailure(
    await api('post', '/api/holidays', admin).send({ name: 'X', start_date: TODAY, end_date: date }),
    400,
    'INVALID_DATES'
  );
  ok(await api('delete', `/api/holidays/${holiday.id}`, admin));
  assert.deepEqual((await rows()).map(({ days }) => days), [3]);

  ok(await api('patch', '/api/school', admin).send({ weekend_days: [weekdayOf(date), weekdayOf(date)] }));
  assert.deepEqual((await get('/api/school')).weekend_days, [weekdayOf(date)]);
  expectFailure(await save(date, ['present'], admin), 409, 'NOT_A_SCHOOL_DAY');
  assert.deepEqual((await rows()).map(({ days }) => days), [2]);
  ok(await api('patch', '/api/school', admin).send({ weekend_days: [] }));
});

test('frequent absentees, with the parent to call', async () => {
  const path = `/api/attendance/reports/chronic?from=${daysAgo(10)}&to=${TODAY}`;
  const { rows } = await get(`${path}&min=2`);
  assert.deepEqual(rows.map(({ full_name, absent, parent: contact }) => [full_name, absent, contact.name]), [
    ['Bile', 3, 'Parent Bile'],
    ['Cali', 2, 'Parent Cali'],
  ]);
  assert.deepEqual((await get(path)).rows.map(({ full_name }) => full_name), ['Bile']);
  assert.equal((await get(`${path}&classId=${classes.B}`)).rows.length, 0);
  assert.equal((await api('get', path, otherAdmin)).status, 409);
});

test('a parent sees the days of their own child only', async () => {
  const own = await get(`/api/students/${students[1]}/attendance`, parent);
  assert.equal(own.days.find(({ date }) => date === TODAY).status, 'absent');
  assert.deepEqual([own.year_totals.absent, own.year_totals.rate], [3, 0]);
  expectFailure(await api('get', `/api/students/${students[0]}/attendance`, parent), 404, 'NOT_FOUND');
  expectFailure(await api('get', `/api/students/${students[0]}/attendance`, otherAdmin), 404, 'NOT_FOUND');
});

test('a student who moves keeps the earlier days in the old class', async () => {
  ok(await api('post', `/api/students/${students[0]}/transfer-class`, admin).send({ class_id: classes.B }));
  assert.deepEqual(ok(await sheet()).students.map(({ full_name }) => full_name), ['Bile', 'Cali']);
  assert.equal(ok(await sheet(daysAgo(2))).students.length, 3);
  assert.deepEqual(ok(await sheet(TODAY, admin, classes.B)).students.map(({ full_name }) => full_name), ['Amina']);
});
