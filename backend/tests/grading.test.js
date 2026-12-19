const { db, api, tokenFor, resetDatabase, createSchools, createUser } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const GradeEntry = require('../models/GradeEntry');
const GradeSubmission = require('../models/GradeSubmission');
const GradingTemplate = require('../models/GradingTemplate');
const { makesHundred, isScore, totalOf, averageOf } = require('../utils/gradeHelpers');

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};
const daysAgo = (count) => {
  const day = new Date();
  day.setDate(day.getDate() - count);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};

let schools;
let admin;
let teacher;
let stranger;
let coordinator;
let student;
let otherAdmin;
let terms;
let classId;
let maths;
let somali;
let parts;
const students = [];
const get = async (path, token = admin) => ok(await api('get', path, token));
const post = (path, body, token = admin) => api('post', path, token).send(body);
const sheetPath = (id = maths, term = terms[0]) => `/api/grades/sheet?classSubjectId=${id}&termId=${term}`;
const sheet = (token = teacher, ...args) => api('get', sheetPath(...args), token);
/** rows: one list of scores per student, undefined leaves a score alone */
const save = (rows, token = teacher, { id = maths, term = terms[0], components = parts } = {}) =>
  api('put', '/api/grades/sheet', token).send({
    class_subject_id: id,
    term_id: term,
    scores: rows.flatMap((scores, s) =>
      scores.flatMap((score, c) =>
        score === undefined ? [] : [{ student_id: students[s], component_id: components[c].id, score }]
      )
    ),
  });
const move = (action, token, extra = {}, id = maths) =>
  post(`/api/grades/${action}`, { class_subject_id: id, term_id: terms[0], ...extra }, token);
const component = (name, max) => ({ name, max_mark: max });

before(async () => {
  await resetDatabase();
  schools = await createSchools();
  await createUser(schools.AAA.id, 'stranger', 'teacher');
  await createUser(schools.AAA.id, 'coord', 'academic_coordinator');
  admin = await tokenFor('AAA', 'admin');
  otherAdmin = await tokenFor('BBB', 'admin');
  teacher = await tokenFor('AAA', 'ahmed');
  stranger = await tokenFor('AAA', 'stranger');
  coordinator = await tokenFor('AAA', 'coord');
  const year = ok(
    await post('/api/academic-years', {
      name: 'Now',
      start_date: daysAgo(100),
      end_date: daysAgo(-100),
      terms: [
        { name: 'Term 1', start_date: daysAgo(100), end_date: daysAgo(-20) },
        { name: 'Term 2', start_date: daysAgo(-21), end_date: daysAgo(-100) },
      ],
    }),
    201
  );
  terms = (await get('/api/academic-years'))[0].terms.map(({ id }) => id);
  const subjects = [];
  for (const [code, name] of [['MAT', 'Maths'], ['SOM', 'Somali']]) {
    subjects.push(ok(await post('/api/subjects', { code, name }), 201).id);
  }
  classId = ok(await post('/api/classes', { academic_year_id: year.id, grade_level: 8, section: 'A' }), 201).id;
  ok(await post(`/api/classes/${classId}/subjects`, { subject_ids: subjects }), 201);
  [maths, somali] = (await get(`/api/classes/${classId}`)).class_subjects.map(({ id }) => id);
  for (const id of [maths, somali]) {
    ok(await api('patch', `/api/class-subjects/${id}`, admin).send({ teacher_id: schools.AAA.teacher.id }));
  }
  for (const full_name of ['Amina', 'Bile', 'Cali']) {
    students.push(ok(await post('/api/students', { full_name, gender: 'female', class_id: classId }), 201).id);
  }
  const login = ok(await post(`/api/students/${students[0]}/login`));
  const first = await tokenFor('AAA', login.username, login.temporaryPassword);
  const passwords = { currentPassword: login.temporaryPassword, newPassword: 'galab-wanaagsan' };
  ok(await post('/api/auth/change-password', passwords, first));
  student = await tokenFor('AAA', login.username);
});
after(() => db.close());

test('scores, totals and averages', () => {
  assert.equal(makesHundred([20, 20, 10, 50].map((max_mark) => ({ max_mark }))), true);
  assert.equal(makesHundred([20, 20, 10, 40].map((max_mark) => ({ max_mark }))), false);
  assert.equal(makesHundred([99.8, 0.2].map((max_mark) => ({ max_mark }))), false);
  assert.deepEqual([isScore(0, 20), isScore(19.5, 20), isScore(20.5, 20), isScore(-1, 20), isScore(3.3, 20)], [true, true, false, false, false]);
  const two = [{ id: 1 }, { id: 2 }];
  const total = (scores) => totalOf(two, (id) => scores[id]);
  assert.deepEqual(total({}), { total: null, complete: false });
  assert.deepEqual(total({ 1: 0 }), { total: 0, complete: false });
  assert.deepEqual(total({ 1: 10.5, 2: 0 }), { total: 10.5, complete: true });
  assert.equal(averageOf([{ total: 80, complete: true }, { total: 85.5, complete: true }, { total: 5, complete: false }]), 82.75);
  assert.equal(averageOf([]), null);
});

test('acceptance 6: a template must make 100', async () => {
  const create = (...marks) => post('/api/grading/templates', { name: 'Half', components: marks.map((max, n) => component(`Part ${n}`, max)) });
  expectFailure(await create(20, 20, 10, 40), 400, 'TEMPLATE_NOT_100');
  expectFailure(await create(), 400, 'TEMPLATE_NOT_100');
  expectFailure(await create(120, -20), 400, 'TEMPLATE_NOT_100');
  ok(await create(50, 50), 201);
  expectFailure(await create(50, 50), 409, 'NAME_TAKEN');
  const [usual, half] = await get('/api/grading/templates');
  assert.deepEqual([usual.is_default, usual.components.map((part) => part.max_mark)], [true, [20, 20, 10, 50]]);
  assert.deepEqual([half.name, half.is_default, half.components.length], ['Half', false, 2]);
  expectFailure(await api('delete', `/api/grading/templates/${usual.id}`, admin), 409, 'TEMPLATE_IS_DEFAULT');
  expectFailure(await api('delete', `/api/grading/templates/${half.id}`, otherAdmin), 404, 'NOT_FOUND');
  expectFailure(await post('/api/grading/templates', {}, teacher), 403, 'FORBIDDEN');
});

test('ten first requests of a new school make one default template', async () => {
  const answers = await Promise.all(Array.from({ length: 10 }, () => api('get', '/api/grading/templates', otherAdmin)));
  assert.deepEqual(answers.map((res) => res.body.length), Array(10).fill(1));
  assert.equal(await GradingTemplate.count({ where: { record_client_id: schools.BBB.id } }), 1);
});

test('acceptance 8: only the teacher of the subject opens its sheet', async () => {
  const own = ok(await sheet());
  parts = own.components;
  assert.deepEqual([own.status, own.refused, own.students.length, own.subject], ['missing', null, 3, 'Maths']);
  expectFailure(await sheet(stranger), 403, 'FORBIDDEN');
  expectFailure(await save([[10]], stranger), 403, 'FORBIDDEN');
  expectFailure(await sheet(student), 403, 'FORBIDDEN');
  expectFailure(await sheet(otherAdmin), 404, 'NOT_FOUND');
  expectFailure(await save([[10]], otherAdmin), 404, 'NOT_FOUND');
  assert.equal((await get('/api/grades/status', stranger)).sheets.length, 0);
  assert.equal((await get('/api/grades/status', teacher)).sheets.length, 2);
  // The coordinator looks, but does not enter
  assert.equal(ok(await sheet(coordinator)).refused, 'FORBIDDEN');
  expectFailure(await save([[10]], coordinator), 403, 'FORBIDDEN');
});

test('scores outside their limits are refused and nothing is stored', async () => {
  for (const score of [20.5, -1, 3.3, 'abc']) expectFailure(await save([[score]]), 400, 'INVALID_SCORE');
  expectFailure(await save([[10], [21]]), 400, 'INVALID_SCORE');
  expectFailure(await save([[10]], teacher, { components: [{ id: 99999 }] }), 404, 'NOT_FOUND');
  expectFailure(await save([[10]], teacher, { term: terms[1] }), 409, 'TERM_NOT_OPEN');
  assert.deepEqual([await GradeEntry.count(), await GradeSubmission.count()], [0, 0]);
  expectFailure(await move('submit', teacher), 409, 'GRADES_MISSING');
});

test('a draft can be filled in bits, and emptied again', async () => {
  assert.equal(ok(await save([[15.5, 18, 9, 40], [0]])).status, 'draft');
  ok(await save([[], [undefined, 12]]));
  let rows = ok(await sheet()).students;
  assert.deepEqual(rows[0].scores, Object.fromEntries([15.5, 18, 9, 40].map((score, n) => [parts[n].id, score])));
  assert.deepEqual(rows[1].scores, { [parts[0].id]: 0, [parts[1].id]: 12 });
  ok(await save([[], ['']]));
  rows = ok(await sheet()).students;
  assert.deepEqual(rows[1].scores, { [parts[1].id]: 12 });

  const { sheets } = await get('/api/grades/status');
  assert.deepEqual(sheets.map(({ subject, status, entered, needed }) => [subject, status, entered, needed]), [
    ['Maths', 'draft', 5, 12],
    ['Somali', 'missing', 0, 12],
  ]);
});

test('the template is fixed once there are grades', async () => {
  const [usual, half] = await get('/api/grading/templates');
  const change = (id, template) => api('patch', `/api/class-subjects/${id}`, admin).send({ grading_template_id: template });
  expectFailure(await change(maths, half.id), 409, 'TEMPLATE_LOCKED');
  const components = [component('All', 100)];
  expectFailure(await api('patch', `/api/grading/templates/${usual.id}`, admin).send({ name: 'Usual', components }), 409, 'TEMPLATE_IN_USE');
  // A new name is fine
  ok(await api('patch', `/api/grading/templates/${usual.id}`, admin).send({ name: 'Usual', components: usual.components }));

  // Another default does not touch what was entered
  ok(await post(`/api/grading/templates/${half.id}/default`));
  assert.equal(ok(await sheet()).components.length, 4);
  assert.equal(ok(await sheet(teacher, somali)).components.length, 2);
  ok(await change(somali, usual.id));
  assert.equal(ok(await sheet(teacher, somali)).components.length, 4);
  const [subject] = (await get(`/api/classes/${classId}`)).class_subjects.filter(({ id }) => id === somali);
  // The teacher stays when only the template changes
  assert.deepEqual([subject.grading_template_id, subject.teacher], [usual.id, 'ahmed Test']);
  ok(await post(`/api/grading/templates/${usual.id}/default`));

  // Wiped again: free to change
  ok(await save([[5]], teacher, { id: somali }));
  assert.equal(ok(await save([['']], teacher, { id: somali })).status, 'missing');
  ok(await change(somali, null));
});

test('submit, return, publish and unlock', async () => {
  const studentView = () => get(`/api/students/${students[0]}/grades`, student);
  expectFailure(await post(`/api/terms/${terms[0]}/publish`), 409, 'GRADES_NOT_SUBMITTED');
  ok(await move('submit', teacher));
  expectFailure(await move('submit', teacher), 409, 'GRADES_LOCKED');
  expectFailure(await save([[16]]), 409, 'GRADES_LOCKED');
  assert.equal(ok(await sheet()).refused, 'GRADES_LOCKED');
  assert.deepEqual((await studentView()).subjects, []);

  expectFailure(await move('return', teacher, { reason: 'too high' }), 403, 'FORBIDDEN');
  expectFailure(await move('return', coordinator, { reason: '' }), 400, 'REASON_REQUIRED');
  ok(await move('return', coordinator, { reason: 'Bile has no test' }));
  ok(await save([[], [11, undefined, 7.5, 30]]));
  ok(await move('submit', teacher));
  // The administration corrects a submitted sheet; it is logged
  ok(await save([[16]], admin));

  expectFailure(await post(`/api/terms/${terms[0]}/publish`, {}, teacher), 403, 'FORBIDDEN');
  expectFailure(await post(`/api/terms/${terms[0]}/publish`, {}, otherAdmin), 404, 'NOT_FOUND');
  assert.equal(ok(await post(`/api/terms/${terms[0]}/publish`, {}, coordinator)).published, 1);
  const seen = await studentView();
  assert.deepEqual([seen.term.name, seen.average], ['Term 1', 83]);
  assert.deepEqual(seen.subjects.map(({ name, total, complete }) => [name, total, complete]), [['Maths', 83, true]]);
  expectFailure(await api('get', `/api/students/${students[1]}/grades`, student), 404, 'NOT_FOUND');

  expectFailure(await save([[17]], admin), 409, 'GRADES_LOCKED');
  expectFailure(await move('unlock', coordinator, { reason: 'mistake' }), 403, 'FORBIDDEN');
  expectFailure(await move('unlock', admin, {}), 400, 'REASON_REQUIRED');
  ok(await move('unlock', admin, { reason: 'Final counted wrongly' }));
  assert.deepEqual((await studentView()).subjects, []);
  assert.equal((await get(`/api/students/${students[0]}/grades`)).subjects[0].status, 'submitted');
  ok(await save([[undefined, undefined, undefined, 45]], admin));
  ok(await post(`/api/terms/${terms[0]}/publish`, { class_subject_id: maths }));
  assert.equal((await studentView()).average, 88);

  const log = (await get('/api/audit?action=grades')).data;
  assert.deepEqual(log.map(({ action }) => action), [
    'grades.publish', 'grades.change_after_publish', 'grades.unlock', 'grades.publish',
    'grades.change_after_submit', 'grades.submit', 'grades.return', 'grades.submit',
  ]);
  const part = parts[3].name;
  assert.deepEqual([log[1].target, log[1].old_value.scores, log[1].new_value.scores], ['8A, Maths', [`Amina, ${part}: 40`], [`Amina, ${part}: 45`]]);
});

test('saving and submitting at the same moment never changes a submitted sheet', async () => {
  ok(await save([[10], [10], [10]], teacher, { id: somali }));
  const [submitted, ...saves] = await Promise.all([
    move('submit', teacher, {}, somali),
    ...[11, 12, 13, 14].map((score) => save([[score]], teacher, { id: somali })),
  ]);
  ok(submitted);
  assert.ok(saves.every((res) => res.status === 200 || res.body.code === 'GRADES_LOCKED'));
  const score = async () => Object.values(ok(await sheet(teacher, somali)).students[0].scores)[0];
  const settled = await score();
  expectFailure(await save([[19]], teacher, { id: somali }), 409, 'GRADES_LOCKED');
  assert.equal(await score(), settled);
});

test('grades hold back what they depend on, and stay after a move', async () => {
  expectFailure(await api('delete', `/api/class-subjects/${maths}`, admin), 409, 'RECORD_IN_USE');
  const other = ok(await post('/api/classes', { academic_year_id: (await get('/api/academic-years'))[0].id, grade_level: 8, section: 'B' }), 201);
  ok(await post(`/api/students/${students[0]}/transfer-class`, { class_id: other.id }));
  const rows = ok(await sheet()).students;
  assert.deepEqual(rows.map(({ full_name, left }) => [full_name, left]), [['Bile', false], ['Cali', false], ['Amina', true]]);
  assert.equal((await get(`/api/students/${students[0]}/grades`, student)).subjects[0].class, '8A');
});

test('names of totals', async () => {
  const put = (bands, token = admin) => api('put', '/api/grading/bands', token).send({ bands });
  const band = (min, label) => ({ min, label });
  assert.deepEqual(await get('/api/grading/bands'), { pass_mark: 50, bands: null });
  expectFailure(await put([band(50, 'Pass')]), 400, 'INVALID_BANDS');
  expectFailure(await put([band(0, 'Fail'), band(0, 'Pass')]), 400, 'INVALID_BANDS');
  expectFailure(await put([]), 400, 'INVALID_BANDS');
  expectFailure(await put([band(0, 'Fail')], teacher), 403, 'FORBIDDEN');
  ok(await put([band(0, 'Fail'), band(60, 'Pass')]));
  assert.deepEqual(ok(await sheet()).bands, [band(60, 'Pass'), band(0, 'Fail')]);
  ok(await put(null));
  assert.equal((await get('/api/grading/bands')).bands, null);
});
