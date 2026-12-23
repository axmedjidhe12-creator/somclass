// The speed the specification asks for: 100 schools of 1,000 students on one
// server (NFR-06), lists of up to 100 rows under 500 ms and dashboards under
// 1 s at the 95th percentile (NFR-01). Run it on the server hardware.
//
//   npm run perf                     fills the database <DB_NAME>_perf, then measures
//   npm run perf -- --schools 10     a smaller trial
//   npm run perf -- --rounds 50      more requests for each page
//
// It never touches DB_NAME itself. Filling takes long on a slow disk; if it is
// stopped, the next run goes on with the schools still missing. Drop the
// database afterwards: DROP DATABASE <DB_NAME>_perf.
require('./asAdmin');

const options = { schools: 100, students: 1000, days: 20, rounds: 30 };
for (let i = 2; i < process.argv.length; i += 2) {
  const name = process.argv[i].replace(/^--/, '');
  if (!(name in options) || !(Number(process.argv[i + 1]) > 0)) throw new Error(`Unknown option ${process.argv[i]}`);
  options[name] = Number(process.argv[i + 1]);
}
const DATABASE = `${process.env.DB_NAME}_perf`;
if (!/^\w{1,64}$/.test(DATABASE)) throw new Error(`Not a database name: ${DATABASE}`);
process.env.DB_NAME = DATABASE;
// Invented schools: the in-process server must accept every request it sends
process.env.RATE_LIMITING = 'false';
if (process.env.NODE_ENV === 'production') process.env.NODE_ENV = 'development';

const http = require('http');
const { randomUUID } = require('crypto');
const { performance } = require('perf_hooks');
const mysql = require('mysql2/promise');
const { Op } = require('sequelize');
const { env } = require('../config/env');
const logger = require('../utils/logger');

logger.info = () => {};
logger.warn = () => {};

const CLASSES = 25;
const SUBJECTS = [
  ['SOM', 'Af-Soomaali'], ['ENG', 'Ingiriisi'], ['XIS', 'Xisaab'], ['SAY', 'Sayniska'],
  ['TAR', 'Tarbiyo Islaami'], ['CAR', 'Carabi'], ['JUG', 'Juqraafi'], ['TAA', 'Taariikh'],
];
const BOYS = ['Cali', 'Khadar', 'Yuusuf', 'Liibaan', 'Mustafe', 'Cabdiraxmaan', 'Bilaal', 'Zakariye', 'Saalax', 'Ilyaas'];
const GIRLS = ['Hodan', 'Ayaan', 'Nimco', 'Faadumo', 'Sagal', 'Hibaaq', 'Ifrax', 'Deeqa', 'Ruqiya', 'Sucaad'];
const FAMILIES = ['Axmed Warsame', 'Maxamed Faarax', 'Ibraahim Cumar', 'Cabdullaahi Yuusuf', 'Xasan Muuse', 'Ismaaciil Aadan', 'Cismaan Daahir', 'Saleebaan Cige', 'Cabdi Maxamuud', 'Xuseen Bashiir', 'Jaamac Cabdi', 'Siciid Weheliye'];
const PRICE = 1500;
const PASSWORD = 'Perf-Tijaabo-2026';

const codeOf = (n) => `PERF${String(n).padStart(3, '0')}`;
const day = (date) => date.toISOString().slice(0, 10);
const shift = (date, days) => day(new Date(Date.parse(date) + days * 86_400_000));
const seconds = (since) => `${Math.round((performance.now() - since) / 1000)} s`;

async function createDatabase() {
  const connection = await mysql.createConnection({
    host: env.DB_HOST, port: env.DB_PORT, user: env.DB_USER, password: env.DB_PASSWORD,
  });
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.end();
}

/** Requests to the API, as the web app sends them. */
function client(port) {
  return async (token, method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: env.CORS_ORIGIN[0],
        'X-Requested-With': 'XMLHttpRequest',
        'Idempotency-Key': randomUUID(),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  };
}

async function main() {
  await createDatabase();
  const db = require('../database');
  const { migrator } = require('../migrations/runner');
  const seedAll = require('../seeds');
  await migrator.up();
  await seedAll();

  const app = require('../app');
  const Client = require('../models/Client');
  const User = require('../models/User');
  const AttendanceRecord = require('../models/AttendanceRecord');
  const ClassSubject = require('../models/ClassSubject');
  const Enrollment = require('../models/Enrollment');
  const GradeEntry = require('../models/GradeEntry');
  const GradeSubmission = require('../models/GradeSubmission');
  const InvoiceLine = require('../models/InvoiceLine');
  const Parent = require('../models/Parent');
  const ParentStudent = require('../models/ParentStudent');
  const Payment = require('../models/Payment');
  const PaymentAllocation = require('../models/PaymentAllocation');
  const Student = require('../models/Student');
  const { ROLE_IDS } = require('../seeds/roles');
  const { today } = require('../utils/academicHelpers');
  const { defaultTemplate } = require('../utils/gradeHelpers');
  const { hashPassword } = require('../utils/passwordPolicy');

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const call = client(server.address().port);
  const login = async (schoolCode, identifier) =>
    (await call(null, 'POST', '/auth/login', { schoolCode, identifier, password: PASSWORD })).accessToken;

  const now = today();
  const startYear = Number(now.slice(0, 4)) - (Number(now.slice(5, 7)) < 9 ? 1 : 0);
  const yearStart = `${startYear}-09-01`;
  const yearEnd = `${startYear + 1}-06-30`;
  const current = now < yearEnd ? now : yearEnd;
  // The last school days up to today; Saturday and Sunday are the default weekend
  const days = [];
  for (let date = current; days.length < options.days && date >= yearStart; date = shift(date, -1)) {
    if (![0, 6].includes(new Date(date).getUTCDay())) days.push(date);
  }
  const hash = await hashPassword(PASSWORD);

  /** Many rows at once, in parts the database accepts. */
  const insert = async (Model, rows, transaction) => {
    for (let i = 0; i < rows.length; i += 2000) {
      await Model.bulkCreate(rows.slice(i, i + 2000), { transaction, validate: false, hooks: false });
    }
  };

  //#region one school
  async function fill(n) {
    const code = codeOf(n);
    const school = await Client.create({
      code, full_name: `Dugsiga Tijaabada ${n}`, address: 'Jigjiga', country_code: '+251', currency: 'ETB',
    });
    const schoolId = school.id;
    const person = (username, first_name, last_name, role) => ({
      record_client_id: schoolId, username, first_name, last_name, password: hash, role_id: ROLE_IDS[role],
    });
    await insert(User, [
      person('maamule', 'Maxamed', 'Cabdi', 'school_admin'),
      person('xisaabiye', 'Maryan', 'Cusmaan', 'accountant'),
      ...Array.from({ length: CLASSES }, (_, t) => person(`macallin${t + 1}`, BOYS[t % 10], FAMILIES[t % 12], 'teacher')),
    ]);
    const users = new Map(
      (await User.findAll({ where: { record_client_id: schoolId }, attributes: ['id', 'username'] })).map((u) => [u.username, u.id])
    );
    const teachers = Array.from({ length: CLASSES }, (_, t) => users.get(`macallin${t + 1}`));
    const token = await login(code, 'maamule');
    const post = (path, body) => call(token, 'POST', path, body);

    const year = await post('/academic-years', {
      name: `${startYear}/${startYear + 1}`, start_date: yearStart, end_date: yearEnd,
      terms: [
        { name: 'Teeramka 1', start_date: yearStart, end_date: `${startYear + 1}-01-31` },
        { name: 'Teeramka 2', start_date: `${startYear + 1}-02-01`, end_date: yearEnd },
      ],
    });
    const subjectIds = [];
    for (const [subjectCode, name] of SUBJECTS) subjectIds.push((await post('/subjects', { code: subjectCode, name })).id);
    const classIds = [];
    for (let c = 0; c < CLASSES; c++) {
      const made = await post('/classes', {
        academic_year_id: year.id, grade_level: c === 0 ? 0 : Math.ceil(c / 2), section: c % 2 || c === 0 ? 'A' : 'B',
        capacity: 45, class_teacher_id: teachers[c],
      });
      await post(`/classes/${made.id}/subjects`, { subject_ids: subjectIds });
      classIds.push(made.id);
    }
    await post('/fees/items', { academic_year_id: year.id, name: 'Waxbarasho', amount: String(PRICE), frequency: 'monthly' });
    await post('/fees/billing-periods/generate', { academic_year_id: year.id, type: 'month' });
    const months = (await call(token, 'GET', `/fees/billing-periods?yearId=${year.id}`)).filter((p) => p.start_date <= current);
    const { terms } = (await call(token, 'GET', '/academic-years')).find(({ id }) => id === year.id);
    const term = terms.find(({ start_date, end_date }) => start_date <= current && current <= end_date) ?? terms[0];
    const template = await defaultTemplate(schoolId);
    const feeItemId = (await call(token, 'GET', `/fees/items?yearId=${year.id}`))[0].id;

    await db.transaction(async (transaction) => {
      const scope = { where: { record_client_id: schoolId }, transaction };
      const classOf = (i) => Math.floor((i * CLASSES) / options.students);
      // Subject s of class c is taught by teacher c + s: every teacher has several classes
      const taught = await ClassSubject.findAll({ ...scope, attributes: ['id', 'class_id', 'subject_id'] });
      for (const row of taught) {
        const c = classIds.indexOf(row.class_id);
        const s = subjectIds.indexOf(row.subject_id);
        await row.update({ teacher_id: teachers[(c + s) % CLASSES] }, { transaction, hooks: false });
      }

      //#region students and families
      const yy = now.slice(2, 4);
      await insert(
        Student,
        Array.from({ length: options.students }, (_, i) => ({
          record_client_id: schoolId,
          student_code: `${code}-${yy}-${String(i + 1).padStart(4, '0')}`,
          full_name: `${(i % 2 ? GIRLS : BOYS)[Math.floor(i / 2) % 10]} ${FAMILIES[i % 12]}`,
          gender: i % 2 ? 'female' : 'male',
          date_of_birth: `${startYear - 6 - Math.ceil(classOf(i) / 2)}-0${(i % 9) + 1}-1${i % 10}`,
          admission_date: yearStart,
          added_by: users.get('maamule'),
        })),
        transaction
      );
      const students = await Student.findAll({ ...scope, attributes: ['id'], order: [['student_code', 'ASC']] });
      await insert(
        Enrollment,
        students.map(({ id }, i) => ({
          record_client_id: schoolId, student_id: id, class_id: classIds[classOf(i)], academic_year_id: year.id, start_date: yearStart,
        })),
        transaction
      );
      // Two children in a family, in classes far apart
      const half = Math.ceil(options.students / 2);
      await insert(
        Parent,
        Array.from({ length: half }, (_, k) => ({
          record_client_id: schoolId, full_name: `${FAMILIES[k % 12]} ${BOYS[k % 10]}`, phone: `+25191${String(k).padStart(7, '0')}`,
        })),
        transaction
      );
      const parents = await Parent.findAll({ ...scope, attributes: ['id'], order: [['phone', 'ASC']] });
      await insert(
        ParentStudent,
        students.map(({ id }, i) => ({
          record_client_id: schoolId, parent_id: parents[i % half].id, student_id: id, relationship: 'father', is_primary: true,
        })),
        transaction
      );
      //#endregion

      //#region fees: some paid everything, some a part, some nothing
      const share = [1, 1, 0.6, 1, 0, 0.8];
      const lines = [];
      for (const [i, { id }] of students.entries()) {
        let left = share[i % share.length] * PRICE * months.length;
        for (const period of months) {
          const paid = Math.min(left, PRICE);
          left -= paid;
          lines.push({
            record_client_id: schoolId, student_id: id, fee_item_id: feeItemId, billing_period_id: period.id,
            class_id: classIds[classOf(i)], gross: PRICE, discount: 0, net: PRICE, paid,
            status: paid === PRICE ? 'paid' : paid ? 'partial' : 'unpaid', due_date: period.due_date, added_by: users.get('maamule'),
          });
        }
      }
      await insert(InvoiceLine, lines, transaction);
      const lineIds = new Map(
        (await InvoiceLine.findAll({ ...scope, attributes: ['id', 'student_id', 'billing_period_id'], raw: true })).map((line) => [
          `${line.student_id}/${line.billing_period_id}`,
          line.id,
        ])
      );
      const periodOf = new Map(months.map((period) => [period.id, period]));
      const yearOfReceipt = now.slice(0, 4);
      const paidLines = lines.filter(({ paid }) => paid);
      await insert(
        Payment,
        paidLines.map((line, r) => {
          const paidOn = shift(periodOf.get(line.billing_period_id).start_date, r % 20);
          return {
            record_client_id: schoolId, student_id: line.student_id, class_id: line.class_id,
            receipt_no: `${code}-${yearOfReceipt}-${String(r + 1).padStart(6, '0')}`, amount: line.paid, unallocated: 0,
            method: r % 3 ? 'cash' : 'mobile_money', paid_on: paidOn < current ? paidOn : current,
            received_by: users.get('xisaabiye'), idempotency_key: randomUUID(),
          };
        }),
        transaction
      );
      const receipts = new Map(
        (await Payment.findAll({ ...scope, attributes: ['id', 'receipt_no'], raw: true })).map((p) => [p.receipt_no, p.id])
      );
      await insert(
        PaymentAllocation,
        paidLines.map((line, r) => ({
          record_client_id: schoolId,
          payment_id: receipts.get(`${code}-${yearOfReceipt}-${String(r + 1).padStart(6, '0')}`),
          invoice_line_id: lineIds.get(`${line.student_id}/${line.billing_period_id}`),
          amount: line.paid,
        })),
        transaction
      );
      await db.query('INSERT INTO ReceiptCounters (record_client_id, year, last_number) VALUES (?, ?, ?)', {
        replacements: [schoolId, Number(yearOfReceipt), paidLines.length],
        transaction,
      });
      //#endregion

      //#region attendance; today five classes are still waiting
      const records = [];
      for (const [d, date] of days.entries()) {
        for (const [i, { id }] of students.entries()) {
          const c = classOf(i);
          if (date === now && c < 5) continue;
          const turn = (i * 7 + d * 3) % 41;
          records.push({
            record_client_id: schoolId, student_id: id, class_id: classIds[c], date, marked_by: teachers[c],
            status: turn === 0 || i % 97 === d ? 'absent' : turn === 1 ? 'late' : turn === 2 ? 'excused' : 'present',
          });
        }
      }
      await insert(AttendanceRecord, records, transaction);
      //#endregion

      //#region grades of this term, handed in for half of the classes
      const entries = [];
      const submissions = [];
      for (const row of taught) {
        const c = classIds.indexOf(row.class_id);
        if (c > Math.floor(CLASSES / 2)) continue;
        const teacher = teachers[(c + subjectIds.indexOf(row.subject_id)) % CLASSES];
        submissions.push({
          record_client_id: schoolId, class_subject_id: row.id, term_id: term.id, template_id: template.id,
          status: 'submitted', submitted_by: teacher, submitted_at: new Date(),
        });
        for (const [i, { id }] of students.entries()) {
          if (classOf(i) !== c) continue;
          for (const [k, component] of template.components.entries()) {
            const max = Number(component.max_mark);
            entries.push({
              record_client_id: schoolId, student_id: id, class_subject_id: row.id, term_id: term.id, component_id: component.id,
              score: Math.round(max * (0.4 + ((i * 7 + row.subject_id * 3 + k * 5) % 58) / 100) * 2) / 2, entered_by: teacher,
            });
          }
        }
      }
      await insert(GradeSubmission, submissions, transaction);
      await insert(GradeEntry, entries, transaction);
      //#endregion
    });

    // Parents of the first children read the results of their classes
    for (const c of [0, Math.floor(CLASSES / 2)]) await post(`/terms/${term.id}/publish`, { class_id: classIds[c] });
    await school.update({ motto: 'ready' });
  }
  //#endregion

  //#region fill what is missing
  const ready = new Set(
    (await Client.findAll({ where: { code: { [Op.startsWith]: 'PERF' }, motto: 'ready' }, attributes: ['code'] })).map(
      ({ code }) => code
    )
  );
  // A school half made when the last run stopped is put out of the way
  for (const unfinished of await Client.findAll({
    where: { code: { [Op.startsWith]: 'PERF' }, motto: { [Op.or]: [{ [Op.ne]: 'ready' }, { [Op.is]: null }] } },
  })) {
    await unfinished.update({ code: `X${unfinished.id}`, status: 'suspended' });
  }
  const started = performance.now();
  const missing = Array.from({ length: options.schools }, (_, i) => i + 1).filter((n) => !ready.has(codeOf(n)));
  for (const [done, n] of missing.entries()) {
    await fill(n);
    console.log(`made ${codeOf(n)} (${done + 1} of ${missing.length}, ${seconds(started)})`);
  }
  //#endregion

  //#region measure
  const count = async (table) => (await db.query(`SELECT COUNT(*) n FROM \`${table}\``, { type: db.QueryTypes.SELECT }))[0].n;
  const sizes = {};
  for (const table of ['Clients', 'Students', 'InvoiceLines', 'Payments', 'AttendanceRecords', 'GradeEntries']) {
    sizes[table] = await count(table);
  }
  console.log(`\nIn the database: ${Object.entries(sizes).map(([t, n]) => `${t} ${n.toLocaleString('en')}`).join(', ')}`);

  const code = codeOf(Math.ceil(options.schools / 2));
  const school = await Client.findOne({ where: { code } });
  const office = await login(code, 'maamule');
  const year = (await call(office, 'GET', '/academic-years')).find(({ is_active }) => is_active);
  const term = year.terms.find(({ start_date, end_date }) => start_date <= current && current <= end_date) ?? year.terms[0];
  const classes = await call(office, 'GET', `/classes?yearId=${year.id}`);
  const { data: [student] } = await call(office, 'GET', '/students?pageSize=1');
  const teacher = await login(code, 'macallin2');
  const sheetClass = (await call(teacher, 'GET', '/attendance/classes')).classes?.[0] ?? null;
  const { sheets } = await call(teacher, 'GET', `/grades/status?termId=${term.id}`);
  const sheet = sheets.find(({ status }) => status !== 'draft') ?? sheets[0];
  const parentOf = await Parent.findOne({ where: { record_client_id: school.id }, order: [['phone', 'ASC']] });
  if (!parentOf.user_id) await call(office, 'POST', `/parents/${parentOf.id}/login`);
  await User.update(
    { password: hash, must_change_password: false },
    { where: { record_client_id: school.id, role_id: ROLE_IDS.parent } }
  );
  const parent = await login(code, `0${parentOf.phone.slice(4)}`);
  const children = await ParentStudent.findAll({ where: { parent_id: parentOf.id }, attributes: ['student_id'] });
  const child = children[0].student_id;
  const monthStart = `${now.slice(0, 8)}01`;
  const firstClass = classes[0]?.id ?? sheetClass?.id;

  const LIST = 500;
  const DASHBOARD = 1000;
  // The specification sets no time for saving: shown, not judged
  const SAVE = null;
  const cases = [
    ['office', 'dashboard', office, 'GET', '/dashboard/overview', DASHBOARD],
    ['office', 'students, 100 rows', office, 'GET', '/students?pageSize=100', LIST],
    ['office', 'students, search', office, 'GET', '/students?q=Hodan&pageSize=100', LIST],
    ['office', 'one student', office, 'GET', `/students/${student.id}`, LIST],
    ['office', 'student statement', office, 'GET', `/students/${student.id}/statement`, LIST],
    ['office', 'parents, 100 rows', office, 'GET', '/parents?pageSize=100', LIST],
    ['office', 'classes', office, 'GET', `/classes?yearId=${year.id}`, LIST],
    ['office', 'invoices, 100 rows', office, 'GET', '/fees/invoices?pageSize=100', LIST],
    ['office', 'payments, 100 rows', office, 'GET', '/fees/payments?pageSize=100', LIST],
    ['office', 'outstanding fees', office, 'GET', '/fees/outstanding', LIST],
    ['office', 'collections this month', office, 'GET', `/fees/reports/daily?from=${monthStart}&to=${now}`, LIST],
    ['office', 'fees by month', office, 'GET', '/fees/reports/period', LIST],
    ['office', 'fees by class', office, 'GET', '/fees/reports/by-class', LIST],
    ['office', 'record a payment', office, 'POST', '/fees/payments', SAVE,
      () => ({ student_id: student.id, amount: '10', method: 'cash', paid_on: now })],
    ['office', 'attendance by class', office, 'GET', '/attendance/reports/class', LIST],
    ['office', 'often absent', office, 'GET', '/attendance/reports/chronic', LIST],
    ['office', 'grades handed in', office, 'GET', `/grades/status?termId=${term.id}`, LIST],
    ['office', 'report cards of a class', office, 'GET', `/report-cards?classId=${firstClass}&termId=${term.id}`, LIST],
    ['office', 'class analysis', office, 'GET', `/reports/class-analysis?classId=${firstClass}&termId=${term.id}`, LIST],
    ['office', 'activity log', office, 'GET', '/audit', LIST],
    ['teacher', 'dashboard', teacher, 'GET', '/dashboard/overview', DASHBOARD],
    ...(sheetClass && days[0] === now
      ? [
          ['teacher', 'attendance sheet', teacher, 'GET', `/attendance?classId=${sheetClass.id}`, LIST],
          ['teacher', 'save attendance of a class', teacher, 'PUT', '/attendance', SAVE, async () => {
            const { students: present } = await call(teacher, 'GET', `/attendance?classId=${sheetClass.id}`);
            return { class_id: sheetClass.id, date: now, records: present.map(({ id }) => ({ student_id: id, status: 'present' })) };
          }],
        ]
      : []),
    ['teacher', 'grade sheet', teacher, 'GET', `/grades/sheet?classSubjectId=${sheet.class_subject_id ?? sheet.id}&termId=${term.id}`, LIST],
    ['parent', 'dashboard', parent, 'GET', '/dashboard/overview', DASHBOARD],
    ['parent', 'child attendance', parent, 'GET', `/students/${child}/attendance`, LIST],
    ['parent', 'child grades', parent, 'GET', `/students/${child}/grades`, LIST],
    ['parent', 'child report card', parent, 'GET', `/report-cards/${child}`, LIST],
  ];

  const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
  const timeOf = async (token, method, path, body) => {
    const sent = body && (await body());
    const start = performance.now();
    await call(token, method, path, sent);
    return performance.now() - start;
  };
  console.log(`\n${code}: ${options.rounds} requests for each page, in ms\n`);
  console.log(`${'who'.padEnd(8)}${'page'.padEnd(30)}${'p50'.padStart(6)}${'p95'.padStart(6)}${'max'.padStart(6)}${'limit'.padStart(7)}`);
  let failed = 0;
  for (const [who, name, token, method, path, limit, body] of cases) {
    for (let i = 0; i < 3; i++) await timeOf(token, method, path, body);
    const times = [];
    for (let i = 0; i < options.rounds; i++) times.push(await timeOf(token, method, path, body));
    times.sort((a, b) => a - b);
    const p95 = quantile(times, 0.95);
    const slow = limit !== null && p95 > limit;
    if (slow) failed++;
    console.log(
      `${who.padEnd(8)}${name.padEnd(30)}${[quantile(times, 0.5), p95, times.at(-1)].map((t) => String(Math.round(t)).padStart(6)).join('')}${String(limit ?? '-').padStart(7)}  ${slow ? 'TOO SLOW' : limit === null ? '' : 'ok'}`
    );
  }

  // Ten office users at the same time: first in one school, then in ten schools
  const general = (path) => path.replace(/[?&]yearId=\d+/, '');
  const pages = cases.filter(([who, , , method, path]) => who === 'office' && method === 'GET' && !/Id=|\/\d/.test(general(path)));
  async function together(label, schools) {
    const busy = [];
    // Signed in first: checking a password is slow on purpose
    const tokens = [];
    for (const school of schools) tokens.push(await login(school, 'maamule'));
    await Promise.all(
      tokens.map(async (token) => {
        for (let round = 0; round < 3; round++) {
          for (const [, name, , method, path, limit] of pages) {
            busy.push({ time: await timeOf(token, method, general(path)), limit, name, round });
          }
        }
      })
    );
    const p95 = (rows) => Math.round(quantile(rows.map(({ time }) => time).sort((a, b) => a - b), 0.95));
    const slow = busy.filter(({ time, limit }) => time > limit).length;
    const slowest = [...busy].sort((a, b) => b.time - a.time).slice(0, 3).map(({ time, name }) => `${name} ${Math.round(time)} ms`);
    console.log(
      `\n${label}: ${busy.length} requests, p95 ${p95(busy)} ms (first round ${p95(busy.filter(({ round }) => !round))} ms, ` +
        `later ${p95(busy.filter(({ round }) => round))} ms), ${slow} over their limit\nslowest: ${slowest.join(', ')}`
    );
    if (slow > busy.length * 0.05) failed++;
  }
  const crowd = Math.min(10, options.schools);
  await together(`${crowd} users of ${code} at once`, Array(crowd).fill(code));
  await together(`${crowd} schools at once`, Array.from({ length: crowd }, (_, i) => codeOf(i + 1)));
  // Data larger than this is read from the disk again and again
  const [[{ Value: memory }]] = await db.query("SHOW VARIABLES LIKE 'innodb_buffer_pool_size'");
  const [[{ size }]] = await db.query(
    'SELECT SUM(data_length + index_length) size FROM information_schema.tables WHERE table_schema = DATABASE()'
  );
  const mb = (bytes) => `${Math.round(Number(bytes) / 1048576).toLocaleString('en')} MB`;
  console.log(`\nDatabase memory (innodb_buffer_pool_size) ${mb(memory)}, data ${mb(size)}`);
  if (Number(memory) < Number(size)) {
    console.log('The data does not fit in the database memory: with many schools at once it is read from the disk again and again.');
  }

  server.close();
  await db.close();
  if (failed) {
    console.log(`\n${failed} not fast enough`);
    process.exitCode = 1;
  } else console.log('\nAll fast enough');
  //#endregion
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
