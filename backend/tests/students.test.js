const { db, api, login, tokenFor, resetDatabase, createSchools, createUser } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { default: readXlsx } = require('read-excel-file/node');
const Class = require('../models/Class');
const AcademicYear = require('../models/AcademicYear');
const Enrollment = require('../models/Enrollment');
const ImportJob = require('../models/ImportJob');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Student = require('../models/Student');
const User = require('../models/User');
const { buildStudentWorkbook } = require('../utils/studentSheet');

const YY = String(new Date().getFullYear()).slice(2);
const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};

let school;
let admin;
let otherAdmin;
let years;
let classes;
before(async () => {
  await resetDatabase();
  const schools = await createSchools();
  school = schools.AAA;
  admin = await tokenFor('AAA', 'admin');
  otherAdmin = await tokenFor('BBB', 'admin');

  const mine = { record_client_id: school.id };
  const year = (start, extra) =>
    AcademicYear.create({ ...mine, name: `${start}`, start_date: `${start}-09-01`, end_date: `${start + 1}-06-30`, ...extra });
  years = { old: await year(2024), now: await year(2026, { is_active: true }) };
  const create = (of, grade, name, extra) =>
    Class.create({ ...mine, academic_year_id: years[of].id, grade_level: grade, name, ...extra });
  classes = {
    old8: await create('old', 8, '8A'),
    now8: await create('now', 8, '8A', { class_teacher_id: school.teacher.id }),
    now9: await create('now', 9, '9A', { capacity: 2 }),
    now1: await create('now', 1, '1A'),
  };
});
after(() => db.close());

const addStudent = (body, token = admin) =>
  api('post', '/api/students', token).send({ full_name: 'Cali Axmed Warsame', gender: 'male', ...body });
const detail = async (id, token = admin) => ok(await api('get', `/api/students/${id}`, token));
const list = async (query = '', token = admin) => ok(await api('get', `/api/students${query}`, token));

let cali;
let hodan;

test('a student gets a number, a class and a parent; siblings share the parent', async () => {
  cali = ok(
    await addStudent({ class_id: classes.now8.id, parent_name: 'Axmed Warsame', parent_phone: '0915 777 001', relationship: 'father' }),
    201
  );
  hodan = ok(await addStudent({ full_name: 'Hodan Axmed', gender: 'female', class_id: classes.now1.id, parent_phone: '+251915777001' }), 201);
  assert.deepEqual([cali.student_code, hodan.student_code], [`AAA-${YY}-0001`, `AAA-${YY}-0002`]);

  const student = await detail(cali.id);
  assert.deepEqual([student.class.name, student.status, student.login], ['8A', 'active', null]);
  assert.deepEqual(
    student.parents.map((p) => [p.full_name, p.phone, p.relationship, p.is_primary]),
    [['Axmed Warsame', '+251915777001', 'father', true]]
  );
  assert.equal((await detail(hodan.id)).parents[0].id, student.parents[0].id);
});

test('wrong student details are refused and leave nothing behind', async () => {
  const before = await Student.count();
  expectFailure(await addStudent({ full_name: ' ' }), 400, 'REQUIRED');
  expectFailure(await addStudent({ gender: 'x' }), 400, 'REQUIRED');
  expectFailure(await addStudent({ date_of_birth: '2099-01-01' }), 400, 'INVALID_DATE_OF_BIRTH');
  expectFailure(await addStudent({ parent_name: 'Aabe' }), 400, 'INVALID_PHONE');
  expectFailure(await addStudent({ parent_phone: '0915999999' }), 400, 'REQUIRED');
  expectFailure(await addStudent({ class_id: classes.old8.id }), 409, 'CLASS_NOT_IN_ACTIVE_YEAR');
  expectFailure(await addStudent({ student_code: cali.student_code.toLowerCase() }), 409, 'STUDENT_CODE_TAKEN');
  assert.equal(await Student.count(), before);
});

test('parallel registrations get different numbers and never overfill a class', async () => {
  const results = await Promise.all(
    [1, 2, 3, 4].map((n) => addStudent({ full_name: `Parallel ${n}`, class_id: classes.now9.id }))
  );
  assert.deepEqual(results.map((res) => res.status).sort(), [201, 201, 409, 409]);
  const codes = results.filter((res) => res.status === 201).map((res) => res.body.student_code);
  assert.equal(new Set(codes).size, 2);
  assert.equal(await Enrollment.count({ where: { class_id: classes.now9.id } }), 2);
});

test('lists search, filter by class and stay within the school', async () => {
  assert.deepEqual((await list('?q=hodan')).data.map((s) => [s.full_name, s.class.name]), [['Hodan Axmed', '1A']]);
  assert.equal((await list(`?q=${cali.student_code}`)).meta.total, 1);
  assert.equal((await list(`?classId=${classes.now9.id}`)).meta.total, 2);
  const loose = ok(await addStudent({ full_name: 'Aan Fasal Lahayn' }), 201);
  assert.deepEqual((await list('?classId=none')).data.map((s) => s.id), [loose.id]);
  assert.equal((await list('?pageSize=2')).data.length, 2);
  assert.equal((await list('', otherAdmin)).meta.total, 0);
  assert.equal((await list(`?classId=${classes.now8.id}`, otherAdmin)).meta.total, 0);

  ok(await api('delete', `/api/students/${loose.id}`, admin));
  expectFailure(await api('get', `/api/students/${loose.id}`, admin), 404, 'NOT_FOUND');
});

test('changing class keeps the history, with one active place per year', async () => {
  const move = (class_id) => api('post', `/api/students/${cali.id}/transfer-class`, admin).send({ class_id });
  expectFailure(await move(classes.now8.id), 409, 'SAME_CLASS');
  expectFailure(await move(classes.now9.id), 409, 'CLASS_FULL');
  ok(await move(classes.now1.id));
  const { enrollments } = await detail(cali.id);
  assert.deepEqual(enrollments.map((e) => [e.class.name, e.status, Boolean(e.end_date)]), [
    ['1A', 'active', false],
    ['8A', 'left', true],
  ]);
  // Even past the application, the database refuses a second one.
  const second = { record_client_id: school.id, student_id: cali.id, class_id: classes.now9.id, academic_year_id: years.now.id, start_date: '2026-09-01' };
  await assert.rejects(Enrollment.create(second), { name: 'SequelizeUniqueConstraintError' });
  ok(await move(classes.now8.id));
});

test('a student who leaves keeps their record but frees the place', async () => {
  const { id } = ok(await addStudent({ full_name: 'Guuray', class_id: classes.now8.id }), 201);
  ok(await api('post', `/api/students/${id}/status`, admin).send({ status: 'transferred', reason: 'Guurid' }));
  const student = await detail(id);
  assert.deepEqual([student.status, student.class, student.enrollments[0].status], ['transferred', null, 'left']);
  assert.equal((await list('?q=Guuray')).meta.total, 0);
  assert.equal((await list('?q=Guuray&status=all')).meta.total, 1);
  const move = api('post', `/api/students/${id}/transfer-class`, admin).send({ class_id: classes.now8.id });
  expectFailure(await move, 409, 'STUDENT_NOT_ACTIVE');
  const log = ok(await api('get', '/api/audit?action=student.status.change', admin)).data[0];
  assert.deepEqual([log.target, log.old_value.status, log.new_value.status], ['Guuray', 'active', 'transferred']);
});

const firstLogin = async (code, identifier, password) => {
  const res = await login(code, identifier, password);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  await User.update({ must_change_password: false }, { where: { record_client_id: school.id } });
  return tokenFor(code, identifier, password);
};

test('a parent signs in by phone and sees only their own children', async () => {
  const { parents } = await detail(cali.id);
  const issued = ok(await api('post', `/api/parents/${parents[0].id}/login`, admin));
  assert.deepEqual([issued.username, issued.phone], ['p251915777001', '+251915777001']);
  const parent = await firstLogin('AAA', '0915777001', issued.temporaryPassword);

  assert.deepEqual((await list('', parent)).data.map((s) => s.id), [cali.id, hodan.id]);
  const child = await detail(cali.id, parent);
  assert.deepEqual([child.parents, child.login], [null, null]);
  const { data } = await list('?q=Parallel');
  expectFailure(await api('get', `/api/students/${data[0].id}`, parent), 404, 'NOT_FOUND');
  assert.equal((await list('?q=Parallel', parent)).meta.total, 0);
  for (const path of ['/api/parents', '/api/classes', '/api/students/export', '/api/subjects']) {
    expectFailure(await api('get', path, parent), 403, 'FORBIDDEN');
  }

  // Unlinking takes effect at once.
  ok(await api('delete', `/api/students/${hodan.id}/parents/${parents[0].id}`, admin));
  assert.deepEqual((await list('', parent)).data.map((s) => s.id), [cali.id]);

  // A login is kept in step with the phone.
  ok(await api('patch', `/api/parents/${parents[0].id}`, admin).send({ full_name: 'Axmed Warsame', phone: '0915777009' }));
  assert.equal((await login('AAA', '0915777009', issued.temporaryPassword)).status, 200);
  assert.equal((await login('AAA', '0915777001', issued.temporaryPassword)).status, 401);

  // Asking again gives a new password for the same login.
  const again = ok(await api('post', `/api/parents/${parents[0].id}/login`, admin));
  assert.equal(again.username, issued.username);
  assert.notEqual(again.temporaryPassword, issued.temporaryPassword);
});

test('a student signs in with their number and sees only themselves', async () => {
  const issued = ok(await api('post', `/api/students/${cali.id}/login`, admin));
  assert.equal(issued.username, cali.student_code.toLowerCase());
  const token = await firstLogin('AAA', issued.username, issued.temporaryPassword);
  assert.deepEqual((await list('', token)).data.map((s) => s.id), [cali.id]);
  expectFailure(await api('get', `/api/students/${hodan.id}`, token), 404, 'NOT_FOUND');
  expectFailure(await api('delete', `/api/students/${cali.id}`, admin), 409, 'RECORD_IN_USE');
  const staff = ok(await api('get', '/api/users', admin)).map((user) => user.username);
  assert.ok(!staff.includes(issued.username));
});

test('a teacher sees the students of their own classes, without parents', async () => {
  const teacher = await tokenFor('AAA', 'ahmed');
  assert.deepEqual((await list('', teacher)).data.map((s) => s.id), [cali.id]);
  assert.equal((await detail(cali.id, teacher)).parents, null);
  expectFailure(await api('get', `/api/students/${hodan.id}`, teacher), 404, 'NOT_FOUND');
  expectFailure(await addStudent({}, teacher), 403, 'FORBIDDEN');
});

test('a staff member who is also a parent gets a separate login', async () => {
  const body = { full_name: 'Ahmed Macallin', phone: school.teacher.phone, relationship: 'father' };
  const linked = ok(await api('post', `/api/students/${hodan.id}/parents`, admin).send(body), 201);
  assert.equal(linked.existed, false);
  expectFailure(await api('post', `/api/students/${hodan.id}/parents`, admin).send(body), 409, 'ALREADY_LINKED');
  const issued = ok(await api('post', `/api/parents/${linked.id}/login`, admin));
  assert.deepEqual([issued.phone, issued.username], [null, 'p251915000001']);
  // The phone still opens the staff account.
  assert.equal((await login('AAA', school.teacher.phone)).body.user.role_key, 'teacher');

  // Once given a staff role, it is no longer reset from the parent page.
  await User.update({ role_id: school.admin.role_id }, { where: { username: issued.username } });
  expectFailure(await api('post', `/api/parents/${linked.id}/login`, admin), 403, 'FORBIDDEN');
  expectFailure(await api('delete', `/api/parents/${linked.id}`, admin), 409, 'RECORD_IN_USE');
});

test('another school cannot reach students or parents', async () => {
  const { id: parentId } = (await detail(cali.id)).parents[0];
  const attempts = [
    ['get', `/api/students/${cali.id}`],
    ['patch', `/api/students/${cali.id}`, { full_name: 'Hacked' }],
    ['delete', `/api/students/${cali.id}`],
    ['post', `/api/students/${cali.id}/status`, { status: 'withdrawn' }],
    ['post', `/api/students/${cali.id}/transfer-class`, { class_id: classes.now1.id }],
    ['post', `/api/students/${cali.id}/login`],
    ['post', `/api/students/${cali.id}/parents`, { parent_id: parentId, relationship: 'father' }],
    ['patch', `/api/students/${cali.id}/parents/${parentId}`, { relationship: 'mother' }],
    ['delete', `/api/students/${cali.id}/parents/${parentId}`],
    ['get', `/api/parents/${parentId}`],
    ['patch', `/api/parents/${parentId}`, { full_name: 'Hacked', phone: '0915000000' }],
    ['delete', `/api/parents/${parentId}`],
    ['post', `/api/parents/${parentId}/login`],
    ['post', '/api/promotions', { from_class_id: classes.old8.id, students: [{ id: cali.id, action: 'graduate' }] }],
  ];
  for (const [method, path, body] of attempts) {
    const res = await api(method, path, otherAdmin).send(body);
    assert.equal(res.status, 404, `${method} ${path}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  assert.equal(ok(await api('get', '/api/parents', otherAdmin)).meta.total, 0);
  assert.equal(ok(await api('get', '/api/parents?q=0915777009', admin)).meta.total, 1);
});

//#region import
const validate = (content, name = 'arday.csv', token = admin) =>
  api('post', '/api/imports/students/validate', token).attach('file', Buffer.from(content), name);

test('an import shows every problem and stores nothing until it is correct', async () => {
  const before = await Student.count();
  const csv = [
    'Magaca oo buuxa;Jinsiga;Taariikhda dhalashada;Fasalka;Lambarka ardayga;Telefoonka waalidka;Magaca waalidka;Xiriirka',
    'Faadumo Cali;Dheddig;25/03/2014;8a;;0915888001;Cali Nuur;Aabe',
    ';Lab;31/02/2014;7Z;;;Jaamac;',
    `Xasan;x;2999-01-01;9A;${cali.student_code};12;;Adeer`,
    ';;;;;;;',
    'Labo;Lab;;;K-1;;;',
    'Saddex;Lab;;;k-1;;;',
  ].join('\n');
  const job = ok(await validate(csv), 201);
  const codes = job.rows.map((row) => [row.line, row.errors.map((e) => `${e.field}:${e.code}`).sort()]);
  assert.deepEqual(codes, [
    [2, []],
    [3, ['class:CLASS_NOT_FOUND', 'date_of_birth:INVALID_DATE', 'full_name:REQUIRED', 'parent_phone:REQUIRED']],
    [
      4,
      [
        'class:CLASS_FULL',
        'date_of_birth:INVALID_DATE_OF_BIRTH',
        'gender:INVALID_GENDER',
        'parent_phone:INVALID_PHONE',
        'relationship:INVALID_RELATIONSHIP',
        'student_code:STUDENT_CODE_TAKEN',
      ],
    ],
    [6, []],
    [7, ['student_code:CODE_TWICE_IN_FILE']],
  ]);
  assert.equal(job.error_rows, 3);
  expectFailure(await api('post', `/api/imports/${job.id}/commit`, admin), 409, 'IMPORT_HAS_ERRORS');
  assert.equal(await Student.count(), before);
});

test('files that are not a student list are refused', async () => {
  expectFailure(await validate('Magaca,Jinsiga\n'), 400, 'IMPORT_EMPTY');
  expectFailure(await validate('a,b\n1,2'), 400, 'IMPORT_MISSING_COLUMNS');
  expectFailure(await validate('PK broken', 'x.xlsx'), 400, 'INVALID_FILE');
  expectFailure(await validate(Buffer.from([0xd0, 0xcf, 0, 0]), 'x.xls'), 400, 'INVALID_FILE');
  expectFailure(await api('post', '/api/imports/students/validate', admin), 400, 'INVALID_FILE');
  const many = `name,gender\n${'x,m\n'.repeat(2001)}`;
  expectFailure(await validate(many), 400, 'IMPORT_TOO_LARGE');
  expectFailure(await validate('name,gender\nx,m', 'a.csv', otherAdmin), 409, 'NO_ACTIVE_YEAR');
});

test('a real Excel list of 600 students is imported once, completely', async () => {
  const rows = Array.from({ length: 600 }, (_, n) => ({
    full_name: `Arday ${n}`,
    gender: n % 2 ? 'female' : 'male',
    date_of_birth: '2014-03-25',
    class: n % 2 ? '8A' : '1A',
    // two children per family; the second row leaves the name out
    parent_name: n % 2 ? undefined : `Waalid ${n / 2}`,
    parent_phone: `0925${String(Math.floor(n / 2)).padStart(6, '0')}`,
    relationship: 'mother',
  }));
  const job = ok(await validate(await buildStudentWorkbook(rows, 'so'), 'liis.xlsx'), 201);
  assert.deepEqual([job.total_rows, job.error_rows], [600, 0], JSON.stringify(job.rows.find((r) => r.errors.length)));
  const commit = (token = admin) => api('post', `/api/imports/${job.id}/commit`, token);
  expectFailure(await commit(otherAdmin), 404, 'NOT_FOUND');

  const before = { students: await Student.count(), parents: await Parent.count(), links: await ParentStudent.count() };
  const [first, second] = await Promise.all([commit(), commit()]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  assert.deepEqual([first, second].find((res) => res.status === 200).body, { students: 600, parents: 300 });
  assert.equal(await Student.count(), before.students + 600);
  assert.equal(await Parent.count(), before.parents + 300);
  assert.equal(await ParentStudent.count(), before.links + 600);
  assert.equal((await ImportJob.findByPk(job.id)).rows, null);

  const found = (await list('?q=Arday 599')).data[0];
  const student = await detail(found.id);
  assert.deepEqual([student.gender, student.date_of_birth, student.class.name], ['female', '2014-03-25', '8A']);
  assert.deepEqual([student.parents[0].full_name, student.parents[0].relationship], ['Waalid 299', 'mother']);

  const again = ok(await validate(await buildStudentWorkbook(rows.slice(0, 1), 'en'), 'liis.xlsx'), 201);
  assert.equal(again.rows[0].warnings[0].code, 'POSSIBLE_DUPLICATE');
});

const binary = (req) =>
  req.buffer().parse((res, done) => {
    const chunks = [];
    res.on('data', (chunk) => chunks.push(chunk));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  });

test('the template names the classes, and an export can be read back', async () => {
  const template = await binary(api('get', '/api/imports/students/template?lang=so', admin));
  const sheets = await readXlsx(template.body);
  assert.equal(sheets[0].data.length, 1);
  assert.match(JSON.stringify(sheets[1].data), /1A, 8A, 9A/);

  const exported = await binary(api('get', `/api/students/export?classId=${classes.now8.id}&lang=en`, admin));
  const [{ data }] = await readXlsx(exported.body);
  assert.equal(data.length, 1 + 301);
  assert.ok(data.some((row) => row[0] === cali.student_code && row[4] === '8A' && row[7] === '+251915777009'));
});
//#endregion

test('promotion moves, retains and graduates, exactly once', async () => {
  const people = [];
  for (const name of ['Gudbay', 'Haray', 'Qalinjabiyay', 'Sugaya']) {
    const student = await Student.create({
      record_client_id: school.id, student_code: name.toUpperCase(), full_name: name, gender: 'male', admission_date: '2024-09-01',
    });
    await Enrollment.create({
      record_client_id: school.id, student_id: student.id, class_id: classes.old8.id, academic_year_id: years.old.id, start_date: '2024-09-01',
    });
    people.push(student.id);
  }
  const [up, stay, done, waiting] = people;
  const promote = (body) =>
    api('post', '/api/promotions', admin).send({
      from_class_id: classes.old8.id,
      to_class_id: classes.now1.id,
      retain_class_id: classes.now8.id,
      students: [{ id: up, action: 'promote' }, { id: stay, action: 'retain' }, { id: done, action: 'graduate' }],
      ...body,
    });

  expectFailure(await promote({ to_class_id: null }), 400, 'REQUIRED');
  expectFailure(await promote({ to_class_id: classes.now9.id }), 409, 'CLASS_FULL');
  expectFailure(await promote({ from_class_id: classes.now8.id }), 409, 'PROMOTION_SAME_YEAR');
  expectFailure(await promote({ to_class_id: classes.old8.id }), 409, 'CLASS_NOT_IN_ACTIVE_YEAR');
  expectFailure(await promote({ students: [{ id: up, action: 'promote' }, { id: up, action: 'retain' }] }), 409, 'PROMOTION_STUDENT_MOVED');
  assert.equal(await Enrollment.count({ where: { class_id: classes.old8.id, status: 'active' } }), 4);

  ok(await promote());
  expectFailure(await promote(), 409, 'PROMOTION_STUDENT_MOVED');
  const shape = async (id) => {
    const { status, class: place, enrollments } = await detail(id);
    return [status, place?.name ?? null, enrollments.map((e) => e.status)];
  };
  assert.deepEqual(await shape(up), ['active', '1A', ['active', 'promoted']]);
  assert.deepEqual(await shape(stay), ['active', '8A', ['active', 'retained']]);
  assert.deepEqual(await shape(done), ['graduated', null, ['promoted']]);
  assert.deepEqual(await shape(waiting), ['active', null, ['active']]);
  const left = ok(await api('get', `/api/classes/${classes.old8.id}`, admin)).students;
  assert.deepEqual(left.map((s) => s.id), [waiting]);
});

test('the dashboard counts for the office only', async () => {
  const office = ok(await api('get', '/api/dashboard/overview', admin));
  assert.deepEqual([office.scope, office.year, office.stats.classes, office.stats.without_class], ['school', '2026', 3, 1]);
  const registrar = await createUser(school.id, 'diiwaan', 'registrar');
  const own = ok(await api('get', '/api/dashboard/overview', await tokenFor('AAA', registrar.username)));
  assert.equal(own.stats.active_users, undefined);
  assert.ok(own.stats.students > 600);
  const teacher = ok(await api('get', '/api/dashboard/overview', await tokenFor('AAA', 'ahmed')));
  assert.deepEqual(teacher.stats, {});
});
