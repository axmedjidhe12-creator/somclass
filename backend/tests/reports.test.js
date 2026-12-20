const { db, api, tokenFor, resetDatabase, createSchools, createUser } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { default: readXlsx } = require('read-excel-file/node');
const AuditLog = require('../models/AuditLog');
const Client = require('../models/Client');
const MessageLog = require('../models/MessageLog');
const ReportComment = require('../models/ReportComment');
const { showDate } = require('../utils/calendar');
const { MESSAGES, unknownIn } = require('../utils/messageTexts');
const { ranksOf } = require('../utils/reportCards');

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

let schools;
const tokens = {};
let year;
let terms;
let classId;
let otherClass;
let sheets;
let parentId;
const students = {};
const as = (who) => tokens[who];
const get = (path, who = 'admin') => api('get', path, as(who));
const post = (path, body, who = 'admin') => api('post', path, as(who)).send(body);
const put = (path, body, who = 'admin') => api('put', path, as(who)).send(body);

/** A first sign-in with the temporary password, and then the real one. */
async function signIn(login) {
  const first = await tokenFor('AAA', login.username, login.temporaryPassword);
  const passwords = { currentPassword: login.temporaryPassword, newPassword: 'galab-wanaagsan' };
  ok(await api('post', '/api/auth/change-password', first).send(passwords));
  return tokenFor('AAA', login.username);
}

/** marks: { name: total }. Half of it in each of the two parts of the template */
async function grade(classSubjectId, marks, publish = true) {
  const { components } = ok(await get(`/api/grades/sheet?classSubjectId=${classSubjectId}&termId=${terms[0]}`));
  const body = { class_subject_id: classSubjectId, term_id: terms[0] };
  const scores = Object.entries(marks).flatMap(([name, total]) =>
    components.map((component) => ({ student_id: students[name], component_id: component.id, score: total / 2 }))
  );
  ok(await put('/api/grades/sheet', { ...body, scores }));
  if (publish) await publishSheet(body);
}
async function publishSheet(body) {
  ok(await post('/api/grades/submit', { ...body, confirm_missing: true }));
  ok(await post(`/api/terms/${terms[0]}/publish`, { class_id: classId }));
}
const cardsOf = async (who = 'admin', term = terms[0]) =>
  ok(await get(`/api/report-cards?classId=${classId}&termId=${term}`, who));
const cardPath = (name) => `/api/report-cards/${students[name]}`;
const cardOf = (all, name) => all.cards.find((card) => card.student.full_name === name);

before(async () => {
  await resetDatabase();
  schools = await createSchools();
  // Weekends would make the attendance of today depend on the day
  await Client.update({ weekend_days: [] }, { where: { code: ['AAA', 'BBB'] } });
  await createUser(schools.AAA.id, 'stranger', 'teacher');
  const classTeacher = await createUser(schools.AAA.id, 'leader', 'class_teacher');
  await createUser(schools.AAA.id, 'coord', 'academic_coordinator');
  await createUser(schools.AAA.id, 'cashier', 'accountant');
  await createUser(schools.AAA.id, 'reg', 'registrar');
  const names = { admin: 'admin', teacher: 'ahmed', stranger: 'stranger', leader: 'leader', coord: 'coord', cashier: 'cashier', registrar: 'reg' };
  for (const [who, username] of Object.entries(names)) tokens[who] = await tokenFor('AAA', username);
  tokens.other = await tokenFor('BBB', 'admin');

  year = ok(
    await post('/api/academic-years', {
      name: 'Now',
      start_date: day(-100),
      end_date: day(100),
      terms: [
        { name: 'Term 1', start_date: day(-100), end_date: day(20) },
        { name: 'Term 2', start_date: day(21), end_date: day(100) },
      ],
    }),
    201
  );
  terms = ok(await get('/api/academic-years'))[0].terms.map(({ id }) => id);
  const template = ok(
    await post('/api/grading/templates', { name: 'Half', components: [{ name: 'One', max_mark: 50 }, { name: 'Two', max_mark: 50 }] }),
    201
  );
  ok(await post(`/api/grading/templates/${template.id}/default`));
  const subjects = [];
  for (const [code, name] of [['MAT', 'Maths'], ['SOM', 'Somali']]) subjects.push(ok(await post('/api/subjects', { code, name }), 201).id);
  const newClass = async (section, teacherId) =>
    ok(await post('/api/classes', { academic_year_id: year.id, grade_level: 8, section, class_teacher_id: teacherId }), 201).id;
  classId = await newClass('A', classTeacher.id);
  otherClass = await newClass('B');
  for (const id of [classId, otherClass]) ok(await post(`/api/classes/${id}/subjects`, { subject_ids: subjects }), 201);
  const subjectsOf = async (id) =>
    Object.fromEntries(ok(await get(`/api/classes/${id}`)).class_subjects.map((row) => [row.subject.code, row.id]));
  sheets = { ...(await subjectsOf(classId)), other: await subjectsOf(otherClass) };
  ok(await api('patch', `/api/class-subjects/${sheets.MAT}`, as('admin')).send({ teacher_id: schools.AAA.teacher.id }));

  for (const name of ['Amina', 'Bile', 'Cali', 'Deeqa']) {
    const body = { full_name: name, gender: 'female', class_id: classId };
    if (name !== 'Deeqa') Object.assign(body, { parent_name: `Parent of ${name}`, parent_phone: `091500010${Object.keys(students).length}` });
    students[name] = ok(await post('/api/students', body), 201).id;
  }
  parentId = ok(await get(`/api/students/${students.Amina}`)).parents[0].id;
  tokens.parent = await signIn(ok(await post(`/api/parents/${parentId}/login`)));
  tokens.student = await signIn(ok(await post(`/api/students/${students.Bile}/login`)));
});
after(() => db.close());

//#region report cards
test('acceptance 7: 88, 85, 85 and 80 rank 1, 2, 2 and 4', () => {
  assert.deepEqual(ranksOf([88, 85, 85, 80]), [1, 2, 2, 4]);
  assert.deepEqual(ranksOf([80, null, 88, 85, 85]), [4, null, 1, 2, 2]);
  assert.deepEqual(ranksOf([]), []);
});

test('before anything is published there is no card for a family', async () => {
  expectFailure(await get(cardPath('Amina'), 'parent'), 404, 'NO_REPORT_CARD');
  const all = await cardsOf();
  assert.deepEqual([all.cards.length, all.ranked, all.cards[0].rank, all.cards[0].incomplete], [4, 0, null, true]);
});

test('cards have scores, average, rank and what is missing', async () => {
  await grade(sheets.MAT, { Amina: 88, Bile: 85, Cali: 90, Deeqa: 80 });
  let all = await cardsOf();
  assert.deepEqual(all.subjects.map(({ published }) => published), [true, false]);
  assert.deepEqual([cardOf(all, 'Cali').rank, cardOf(all, 'Cali').incomplete], [1, true]);

  // Not published: not on the card, not even for the office
  await grade(sheets.SOM, { Amina: 88, Bile: 85, Cali: 80, Deeqa: 80 }, false);
  assert.equal(cardOf(await cardsOf(), 'Amina').subjects[1].total, null);
  await publishSheet({ class_subject_id: sheets.SOM, term_id: terms[0] });
  all = await cardsOf();
  assert.deepEqual(all.cards.map(({ average, rank, incomplete }) => [average, rank, incomplete]), [
    [88, 1, false],
    [85, 2, false],
    [85, 2, false],
    [80, 4, false],
  ]);
  const { subjects, attendance } = cardOf(all, 'Amina');
  assert.deepEqual(subjects[0].components, [{ name: 'One', max_mark: 50, score: 44 }, { name: 'Two', max_mark: 50, score: 44 }]);
  assert.equal(attendance.rate, null);
  assert.deepEqual([all.ranked, all.class.class_teacher, all.school.full_name], [4, 'leader Test', 'School AAA']);
  assert.equal((await cardsOf('admin', terms[1])).cards[0].average, null);
});

test('each sees only the own cards', async () => {
  const own = ok(await get(cardPath('Amina'), 'parent'));
  assert.deepEqual([own.cards.length, own.cards[0].rank, own.ranked, own.may_comment], [1, 1, 4, []]);
  expectFailure(await get(cardPath('Bile'), 'parent'), 404, 'NOT_FOUND');
  assert.equal(ok(await get(cardPath('Bile'), 'student')).cards[0].rank, 2);
  const ofClass = `/api/report-cards?classId=${classId}&termId=${terms[0]}`;
  for (const who of ['parent', 'student', 'stranger', 'other']) expectFailure(await get(ofClass, who), 404, 'NOT_FOUND');
  expectFailure(await get(ofClass, 'cashier'), 403, 'FORBIDDEN');
  expectFailure(await get(cardPath('Amina'), 'other'), 404, 'NOT_FOUND');
  assert.equal((await cardsOf('teacher')).cards.length, 4);
  expectFailure(await get(`/api/report-cards?classId=${classId}&termId=999`), 404, 'NOT_FOUND');
});

test('a school can leave ranks off the cards', async () => {
  ok(await api('patch', '/api/school', as('admin')).send({ show_rank: 'false' }));
  for (const all of [await cardsOf(), ok(await get(cardPath('Amina'), 'parent'))]) {
    assert.deepEqual([all.ranked, all.cards[0].rank, all.cards[0].average], [null, null, 88]);
  }
  ok(await api('patch', '/api/school', as('admin')).send({ show_rank: true }));
  assert.equal((await cardsOf()).cards[0].rank, 1);
});

test('grades move along with a student, and those who leave keep a card without a rank', async () => {
  ok(await post(`/api/students/${students.Deeqa}/transfer-class`, { class_id: otherClass }));
  const moved = ok(await get(cardPath('Deeqa')));
  assert.deepEqual([moved.class.name, moved.cards[0].average, moved.cards[0].rank, moved.ranked], ['8B', 80, 1, 1]);
  assert.equal((await cardsOf()).cards.length, 3);
  ok(await post(`/api/students/${students.Deeqa}/transfer-class`, { class_id: classId }));

  ok(await post(`/api/students/${students.Deeqa}/status`, { status: 'transferred', reason: 'Moved away' }));
  const left = ok(await get(cardPath('Deeqa')));
  assert.deepEqual([left.class.name, left.cards[0].average, left.cards[0].rank, left.ranked], ['8A', 80, null, 3]);
});

test('comments: the class teacher writes one, the office both', async () => {
  const path = (name) => `/api/report-comments/${students[name]}?termId=${terms[0]}`;
  const mine = { class_teacher_comment: 'Works hard' };
  expectFailure(await put(path('Amina'), mine, 'teacher'), 403, 'FORBIDDEN');
  expectFailure(await put(path('Amina'), mine, 'parent'), 403, 'FORBIDDEN');
  expectFailure(await put(path('Amina'), mine, 'other'), 404, 'NOT_FOUND');
  expectFailure(await put(path('Amina'), { ...mine, director_comment: 'Good' }, 'leader'), 403, 'FORBIDDEN');
  ok(await put(path('Amina'), mine, 'leader'));
  ok(await put(path('Amina'), { director_comment: 'Good' }, 'coord'));
  const card = ok(await get(cardPath('Amina'), 'parent')).cards[0];
  assert.deepEqual([card.class_teacher_comment, card.director_comment], ['Works hard', 'Good']);
  assert.deepEqual((await cardsOf('leader')).may_comment, ['class_teacher_comment']);
  assert.deepEqual((await cardsOf('teacher')).may_comment, []);
  // The same text again is not a change
  ok(await put(path('Amina'), mine, 'leader'));
  assert.equal(await AuditLog.count({ where: { action: 'reportcard.comment' } }), 2);
  await Promise.all(['a', 'b', 'c', 'd'].map((director_comment) => put(path('Bile'), { director_comment })));
  assert.equal(await ReportComment.count({ where: { student_id: students.Bile } }), 1);
  expectFailure(await put(path('Amina'), { director_comment: 'x'.repeat(501) }), 400, 'VALIDATION_ERROR');
});

test('class analysis: average, highest, lowest and pass rate', async () => {
  ok(await api('patch', '/api/school', as('admin')).send({ pass_mark: 86 }));
  const path = `/api/reports/class-analysis?classId=${classId}&termId=${terms[0]}`;
  const result = ok(await get(path, 'leader'));
  const { name, students: count, average, highest, lowest, passed, pass_rate } = result.subjects[0];
  assert.deepEqual([name, count, average, highest, lowest, passed, pass_rate], ['Maths', 3, 87.67, 90, 85, 2, 67]);
  assert.deepEqual(result.students.map(({ full_name, rank }) => [full_name, rank]), [['Amina', 1], ['Bile', 2], ['Cali', 2]]);
  expectFailure(await get(path, 'teacher'), 403, 'FORBIDDEN');
  expectFailure(await get(path, 'other'), 404, 'NOT_FOUND');
  ok(await api('patch', '/api/school', as('admin')).send({ pass_mark: 50 }));
});
//#endregion

//#region messages
test('the usual texts use only what they can fill', () => {
  for (const [key, { so, en }] of Object.entries(MESSAGES)) assert.deepEqual([key, unknownIn(key, so), unknownIn(key, en)], [key, [], []]);
});

test('a prepared message has the facts, the phone and the school’s own text', async () => {
  const prepare = (body, who) => post('/api/messages/prepare', { student_id: students.Amina, ...body }, who);
  const absent = ok(await prepare({ template: 'absent', date: '2026-03-25', language: 'en' }, 'teacher'));
  assert.deepEqual([absent.name, absent.phone], ['Parent of Amina', '+251915000100']);
  assert.match(absent.text, /^Hello Parent of Amina, Amina was not at school on 25\/03\/2026\..* School AAA$/);
  const results = ok(await prepare({ template: 'results' }));
  assert.deepEqual([results.language, /Term 1/.test(results.text), /88 \/ 100/.test(results.text)], ['so', true, true]);

  const path = '/api/messages/templates/absent';
  expectFailure(await put(path, { en: 'Dear {parent}' }), 400, 'UNKNOWN_PLACEHOLDER');
  expectFailure(await put(path, { en: 'Dear' }, 'teacher'), 403, 'FORBIDDEN');
  ok(await put(path, { en: '{student_name} ({class_name}): {date}' }));
  assert.equal(ok(await prepare({ template: 'absent', date: '2026-03-25', language: 'en' })).text, 'Amina (8A): 25/03/2026');
  const find = async (who) => ok(await get('/api/messages/templates', who)).find(({ key }) => key === 'absent');
  assert.deepEqual([(await find()).changed, (await find()).so], [true, MESSAGES.absent.so]);
  assert.equal((await find('other')).changed, false);
  ok(await put(path, { en: '' }));
  assert.deepEqual([(await find()).changed, (await find()).en], [false, MESSAGES.absent.en]);
});

test('messages keep to what the sender may know', async () => {
  const prepare = (body, who) => post('/api/messages/prepare', body, who);
  expectFailure(await prepare({ template: 'fee_reminder', student_id: students.Amina }, 'teacher'), 403, 'FORBIDDEN');
  expectFailure(await prepare({ template: 'results', student_id: students.Amina }, 'cashier'), 403, 'FORBIDDEN');
  expectFailure(await prepare({ student_id: students.Amina }, 'stranger'), 404, 'NOT_FOUND');
  expectFailure(await prepare({ student_id: students.Amina }, 'other'), 404, 'NOT_FOUND');
  expectFailure(await prepare({ student_id: students.Amina }, 'parent'), 403, 'FORBIDDEN');
  expectFailure(await prepare({ parent_id: parentId }, 'teacher'), 403, 'FORBIDDEN');
  expectFailure(await prepare({ student_id: students.Bile, parent_id: parentId }), 404, 'NOT_FOUND');
  expectFailure(await prepare({ user_id: schools.AAA.admin.id }), 409, 'NO_PHONE');
  expectFailure(await prepare({ student_id: students.Deeqa }), 409, 'NO_PHONE');
  expectFailure(await prepare({ template: 'fee_reminder', student_id: students.Amina }), 409, 'NOTHING_OWED');
  expectFailure(await prepare({ template: 'general' }), 400, 'REQUIRED');
  assert.equal(ok(await prepare({ user_id: schools.AAA.teacher.id })).phone, '+251915000001');
  assert.equal(ok(await prepare({ parent_id: parentId })).name, 'Parent of Amina');
});

test('a fee reminder says how much and for which months', async () => {
  const item = ok(await post('/api/fees/items', { academic_year_id: year.id, name: 'Tuition', amount: '1500', frequency: 'monthly', class_ids: [classId] }), 201);
  const period = ok(
    await post('/api/fees/billing-periods', { academic_year_id: year.id, name: 'Sept', type: 'month', start_date: day(-50), end_date: day(-21), due_date: day(-40) }),
    201
  );
  ok(await api('patch', `/api/students/${students.Amina}`, as('admin')).send({ admission_date: day(-90) }));
  ok(await post('/api/fees/invoices/generate', { billing_period_id: period.id, item_ids: [item.id], class_ids: [classId] }), 201);
  const message = { template: 'fee_reminder', student_id: students.Amina, language: 'en' };
  assert.match(ok(await post('/api/messages/prepare', message, 'cashier')).text, /1,500 ETB .*\(Sept\)/s);

  const payment = ok(
    await post('/api/fees/payments', { student_id: students.Amina, amount: '500', method: 'cash', paid_on: day(0) }, 'cashier').set(
      'Idempotency-Key',
      '11111111-1111-4111-8111-111111111111'
    ),
    201
  );
  const receipt = { template: 'receipt', student_id: students.Amina, payment_id: payment.id, language: 'en' };
  const { text } = ok(await post('/api/messages/prepare', receipt, 'cashier'));
  assert.match(text, new RegExp(`Receipt ${payment.receipt_no}\\nStudent: Amina\\nPaid: 500 ETB .*\\nStill owed: 1,000 ETB`));
  expectFailure(await post('/api/messages/prepare', { ...receipt, student_id: students.Bile }), 404, 'NOT_FOUND');
});

test('the log tells who wrote to whom, but not what', async () => {
  ok(await post('/api/messages/log', { template: 'absent', student_id: students.Amina }, 'teacher'), 201);
  expectFailure(await post('/api/messages/log', { student_id: students.Amina }, 'parent'), 403, 'FORBIDDEN');
  const { data, meta } = ok(await get('/api/messages/log'));
  const { by, name, phone, template, student } = data[0];
  assert.deepEqual([meta.total, by, name, phone, template, student.full_name], [1, 'ahmed Test', 'Parent of Amina', '+251915000100', 'absent', 'Amina']);
  assert.equal(ok(await get('/api/messages/log?template=receipt')).meta.total, 0);
  assert.equal(ok(await get('/api/messages/log', 'other')).meta.total, 0);
  expectFailure(await get('/api/messages/log', 'teacher'), 403, 'FORBIDDEN');
  assert.equal(await MessageLog.count({ where: { record_client_id: schools.BBB.id } }), 0);
});
//#endregion

test('announcements reach their audience, between their dates', async () => {
  const send = (title, values) => post('/api/announcements', { title, body: 'Text', ...values });
  ok(await send('all', { audience: 'all' }), 201);
  const staff = ok(await send('staff', { audience: 'staff' }), 201);
  ok(await send('parents', { audience: 'parents' }), 201);
  ok(await send('students', { audience: 'students' }), 201);
  ok(await send('8A', { audience: 'class', class_id: classId }), 201);
  ok(await send('8B', { audience: 'class', class_id: otherClass }), 201);
  ok(await send('later', { audience: 'all', published_at: day(1) }), 201);
  ok(await send('past', { audience: 'all', published_at: day(-5), expires_at: day(-1) }), 201);
  ok(await send('today', { audience: 'all', published_at: day(0), expires_at: day(0) }), 201);
  const seen = async (who, query = '') => ok(await get(`/api/announcements${query}`, who)).map(({ title }) => title).sort();
  assert.deepEqual(await seen('parent'), ['8A', 'all', 'parents', 'today']);
  assert.deepEqual(await seen('student'), ['8A', 'all', 'students', 'today']);
  assert.deepEqual(await seen('teacher'), ['8A', 'all', 'staff', 'today']);
  assert.deepEqual(await seen('stranger'), ['all', 'staff', 'today']);
  assert.deepEqual(await seen('cashier'), ['all', 'staff', 'today']);
  assert.deepEqual(await seen('parent', '?all=1'), ['8A', 'all', 'parents', 'today']);
  assert.equal((await seen('admin', '?all=1')).length, 9);
  assert.deepEqual(await seen('other', '?all=1'), []);

  expectFailure(await send('x', { audience: 'class' }), 400, 'REQUIRED');
  expectFailure(await send('x', { audience: 'all', published_at: day(1), expires_at: day(0) }), 400, 'INVALID_DATES');
  expectFailure(await post('/api/announcements', { title: 'x', body: 'y', audience: 'all' }, 'teacher'), 403, 'FORBIDDEN');
  const path = `/api/announcements/${staff.id}`;
  expectFailure(await api('delete', path, as('other')), 404, 'NOT_FOUND');
  ok(await put(path, { title: 'staff', body: 'New', audience: 'class', class_id: otherClass }));
  ok(await put(path, { title: 'everyone', body: 'New', audience: 'all' }));
  assert.ok((await seen('parent')).includes('everyone'));
  ok(await api('delete', path, as('admin')));
  assert.ok(!(await seen('parent')).includes('everyone'));
});

test('dashboards: each role finds the own work', async () => {
  const overview = async (who) => ok(await get('/api/dashboard/overview', who));
  const waiting = ({ attendance }) => attendance.waiting.map(({ name }) => name);
  let admin = await overview('admin');
  // ahmed, stranger and leader; 2 subjects in 8B without grades
  assert.deepEqual([admin.stats.students, admin.stats.teachers, admin.stats.classes, admin.grades_missing], [3, 3, 2, 2]);
  assert.deepEqual([admin.attendance.rate, admin.attendance.classes, waiting(admin)], [null, 1, ['8A']]);
  const records = ['Amina', 'Bile', 'Cali'].map((name) => ({ student_id: students[name], status: name === 'Amina' ? 'absent' : 'present' }));
  ok(await put('/api/attendance', { class_id: classId, date: day(0), records }, 'teacher'));
  admin = await overview('admin');
  assert.deepEqual([admin.attendance.rate, waiting(admin)], [67, []]);

  const teacher = await overview('teacher');
  assert.deepEqual([teacher.grades_missing, waiting(teacher), teacher.fees, teacher.stats], [0, [], undefined, {}]);
  const cashier = await overview('cashier');
  assert.deepEqual([cashier.attendance, cashier.grades_missing, cashier.fees.collected_today], [undefined, undefined, '500.00']);

  const { students: children } = await overview('parent');
  const { full_name, class_name, grades, attendance, balance } = children[0];
  assert.deepEqual([children.length, full_name, class_name, balance], [1, 'Amina', '8A', '1000.00']);
  assert.deepEqual([grades, attendance.rate, attendance.absent], [{ term: 'Term 1', average: 88, pass_mark: 50 }, 0, 1]);
  const [own] = (await overview('student')).students;
  assert.deepEqual([own.full_name, own.balance, own.attendance.rate], ['Bile', null, 100]);
});

//#region settings
test('dates in the Ethiopian calendar', () => {
  assert.equal(showDate('2026-09-11', 'ethiopian'), '1 Meskerem 2019');
  assert.equal(showDate('2026-12-20', 'ethiopian'), '11 Tahsas 2019');
  assert.equal(showDate('2026-12-20', 'gregorian'), '20/12/2026');
});

test('logo, language and calendar of the school', async () => {
  const send = (content, who = 'admin') => api('put', '/api/school/logo', as(who)).attach('file', content, 'logo.png');
  expectFailure(await send(Buffer.from('<svg onload="alert(1)"/>')), 400, 'INVALID_IMAGE');
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)]);
  expectFailure(await send(png, 'teacher'), 403, 'FORBIDDEN');
  // Each test request has its own port, so compare the paths
  const pathOf = (url) => new URL(url).pathname;
  const path = pathOf(ok(await send(png)).logo_url);
  assert.match(path, /\.png$/);
  assert.equal(pathOf(ok(await get('/api/school')).logo_url), path);
  assert.equal(pathOf((await cardsOf()).school.logo_url), path);
  assert.equal(ok(await get('/api/school', 'other')).logo_url, null);
  assert.equal(ok(await api('put', '/api/school/logo', as('admin'))).logo_url, null);

  ok(await api('patch', '/api/school', as('admin')).send({ language: 'en', calendar: 'ethiopian' }));
  const { text } = ok(await post('/api/messages/prepare', { template: 'late', student_id: students.Amina, date: '2026-12-20' }));
  assert.match(text, /arrived late at school on 11 Tahsas 2019/);
  const login = ok(await post(`/api/students/${students.Cali}/login`));
  const session = await api('post', '/api/auth/login').send({ schoolCode: 'AAA', identifier: login.username, password: login.temporaryPassword });
  assert.deepEqual([session.body.user.language, session.body.user.school.calendar], ['en', 'ethiopian']);
});

test('a school takes its own data with it, and only its own', async () => {
  const download = (dataset, who = 'admin', query = '?lang=en') =>
    api('get', `/api/school/export/${dataset}${query}`, as(who)).buffer(true).parse((res, done) => {
      const parts = [];
      res.on('data', (part) => parts.push(part));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
  const rowsOf = async (...args) => {
    const res = await download(...args);
    assert.equal(res.status, 200);
    return (await readXlsx(res.body))[0].data;
  };
  const people = await rowsOf('students');
  assert.deepEqual([people.length, people[1][1], people[1][7]], [5, 'Amina', 'Parent of Amina +251915000100']);
  assert.equal((await rowsOf('parents')).length, 4);
  assert.equal((await rowsOf('payments'))[1][5], 500);
  const invoice = (await rowsOf('invoices')).find((row) => row[1] === 'Amina');
  assert.deepEqual([invoice[7], invoice[8], invoice[10]], [1500, 500, 'partial']);
  const grades = await rowsOf('grades');
  assert.deepEqual([grades.length, grades[1][5], grades[1][6]], [9, 'One: 44, Two: 44', 88]);
  const attendance = await rowsOf('attendance');
  assert.deepEqual([attendance[0].at(-1), attendance[1].at(-1), attendance[2].at(-1)], [day(0), 'A', 'P']);
  for (const dataset of ['students', 'parents', 'payments', 'invoices', 'grades', 'attendance']) {
    assert.equal((await rowsOf(dataset, 'other', '')).length, 1, dataset);
  }
  for (const who of ['registrar', 'cashier', 'teacher', 'parent']) assert.equal((await download('students', who)).status, 403);
  assert.equal((await download('students', 'other', `?yearId=${year.id}`)).status, 404);
  assert.equal(await AuditLog.count({ where: { action: 'data.export', record_client_id: schools.AAA.id } }), 6);
});
//#endregion
