const { db, api, login, tokenFor, resetDatabase, createSchools, createUser } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { default: readXlsx } = require('read-excel-file/node');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const InvoiceLine = require('../models/InvoiceLine');
const Payment = require('../models/Payment');
const PaymentAllocation = require('../models/PaymentAllocation');
const User = require('../models/User');
const { monthsBetween } = require('../utils/billingCalendar');
const { discountFor, allocate, lineStatus } = require('../utils/money');

const expectFailure = (res, status, code) => assert.deepEqual([res.status, res.body.code], [status, code]);
const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};

//#region pure rules
test('percentages come off first, then fixed amounts, and never below zero', () => {
  const percent = (value) => ({ type: 'percent', value });
  const fixed = (value) => ({ type: 'fixed', value });
  assert.equal(discountFor(150_000, []), 0);
  assert.equal(discountFor(150_000, [fixed('100.00'), percent('10.00')]), 25_000);
  assert.equal(discountFor(150_000, [percent('12.50')]), 18_750);
  assert.equal(discountFor(150_000, [percent('60'), percent('60')]), 150_000);
  assert.equal(discountFor(10_000, [fixed('250')]), 10_000);
  assert.equal(discountFor(1_001, [percent('33.33')]), 334);
});

test('a payment fills the lines in order; the rest is credit', () => {
  const lines = [{ id: 1, net: '1500.00', paid: '500.00' }, { id: 2, net: '0.10', paid: '0.00' }, { id: 3, net: '0.20', paid: '0.00' }];
  const parts = (cents) => allocate(cents, lines).parts.map(({ line, cents: part }) => [line.id, part]);
  assert.deepEqual(parts(100_015), [[1, 100_000], [2, 10], [3, 5]]);
  assert.equal(allocate(100_100, lines).rest, 70);
  assert.deepEqual(parts(0), []);
  assert.deepEqual([lineStatus(100, 0), lineStatus(100, 1), lineStatus(100, 100), lineStatus(0, 0)], ['unpaid', 'partial', 'paid', 'paid']);
});

test('months of a year in both calendars, agreeing with the system calendar', () => {
  const gregorian = monthsBetween('2026-09-01', '2027-06-30', 'gregorian', 'en');
  assert.deepEqual([gregorian.length, gregorian[0].name, gregorian.at(-1)], [10, 'September 2026', { name: 'June 2027', start_date: '2027-06-01', end_date: '2027-06-30' }]);

  const months = monthsBetween('2026-09-11', '2027-09-11', 'ethiopian', 'so');
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { name: 'Meskerem 2019', start_date: '2026-09-11', end_date: '2026-10-10' });
  // 2019 is a leap year, so Nehase carries six days of Pagume
  assert.deepEqual(months[11], { name: 'Nehase 2019', start_date: '2027-08-07', end_date: '2027-09-11' });
  const system = new Intl.DateTimeFormat('en-u-ca-ethiopic', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
  months.forEach(({ start_date: date }, index) => assert.equal(system.format(new Date(date)), `${index + 1}/1`));

  // A few days at the edge are not a month to pay for
  assert.equal(monthsBetween('2026-09-01', '2027-06-30', 'ethiopian', 'en')[0].name, 'Meskerem 2019');
});
//#endregion

// A school year around today, so payments of today fall inside it.
const now = new Date();
const START = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
const date = (year, month, day = 1) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

let school;
let other;
let admin;
let otherAdmin;
let cashier;
let year;
let classes;
let periods;
const students = {};
before(async () => {
  await resetDatabase();
  const schools = await createSchools();
  school = schools.AAA;
  other = schools.BBB;
  await createUser(school.id, 'cashier', 'accountant');
  admin = await tokenFor('AAA', 'admin');
  otherAdmin = await tokenFor('BBB', 'admin');
  cashier = await tokenFor('AAA', 'cashier');
  year = await AcademicYear.create({
    record_client_id: school.id,
    name: 'Now',
    start_date: date(START, 9),
    end_date: date(START + 1, 8, 31),
    is_active: true,
  });
  classes = {};
  for (const grade of [8, 9, 10]) {
    classes[grade] = await Class.create({
      record_client_id: school.id,
      academic_year_id: year.id,
      grade_level: grade,
      name: `${grade}A`,
    });
  }
  const add = async (name, grade, extra) => {
    const body = { full_name: name, gender: 'male', admission_date: date(START, 9), class_id: classes[grade]?.id, ...extra };
    students[name] = ok(await api('post', '/api/students', admin).send(body), 201).id;
  };
  await add('Cali', 8, { parent_name: 'Axmed', parent_phone: '0915777001', relationship: 'father' });
  await add('Hodan', 9);
  await add('Sagal', 10);
  // Admitted on and just after the cut-off day of the first month
  await add('Day15', 8, { admission_date: date(START, 9, 15) });
  await add('Day16', 8, { admission_date: date(START, 9, 16) });
});
after(() => db.close());

const post = (path, body, token = admin) => api('post', `/api/fees${path}`, token).send(body);
const get = async (path, token = admin) => ok(await api('get', `/api/fees${path}`, token));
const statement = async (name, token = admin) => ok(await api('get', `/api/students/${students[name]}/statement`, token));
const generate = async (index, token = cashier) =>
  ok(await post('/invoices/generate', { billing_period_id: periods[index].id }, token), 201);
const payRaw = (body, { token = cashier, key = randomUUID() } = {}) => {
  const request = api('post', '/api/fees/payments', token);
  if (key) request.set('Idempotency-Key', key);
  return request.send({ method: 'cash', ...body });
};
const pay = async (name, amount, extra) => ok(await payRaw({ student_id: students[name], amount, ...extra }), 201);
const states = ({ lines }) => lines.map((line) => [line.period.name, line.item.name, line.paid, line.status]);

let tuition;
let exam;

test('the wizard makes the months of a year once', async () => {
  const body = { academic_year_id: year.id, type: 'month', calendar: 'gregorian', due_day: 10, lang: 'en' };
  expectFailure(await post('/billing-periods/generate', body, cashier), 403, 'FORBIDDEN');
  assert.equal(ok(await post('/billing-periods/generate', body), 201).added, 12);
  assert.equal(ok(await post('/billing-periods/generate', body), 201).added, 0);
  periods = await get('/billing-periods', cashier);
  assert.deepEqual([periods[0].name, periods[0].due_date], [`September ${START}`, date(START, 9, 10)]);

  const term = { academic_year_id: year.id, type: 'term', name: 'T1', start_date: date(START, 9), end_date: date(START, 12, 31), due_date: date(START, 9, 20) };
  const { id } = ok(await post('/billing-periods', term), 201);
  expectFailure(await post('/billing-periods', { ...term, name: 'T2' }), 409, 'PERIODS_OVERLAP');
  expectFailure(await post('/billing-periods', { ...term, name: 'T2', end_date: date(START + 2, 1) }), 409, 'PERIOD_OUTSIDE_YEAR');
  expectFailure(await post('/billing-periods', { ...term, due_date: date(START, 8, 1) }), 400, 'INVALID_DUE_DATE');
  ok(await api('delete', `/api/fees/billing-periods/${id}`, admin));
});

test('fee items: amounts are checked and classes must be of the same year', async () => {
  const item = { academic_year_id: year.id, name: 'Tuition', amount: 1500, frequency: 'monthly' };
  for (const amount of [0, -5, '1.234', 'x', '', null, '1e5']) expectFailure(await post('/items', { ...item, amount }), 400, 'INVALID_AMOUNT');
  expectFailure(await post('/items', { ...item, frequency: 'daily' }), 400, 'REQUIRED');
  expectFailure(await post('/items', { ...item, class_ids: [999] }), 404, 'NOT_FOUND');
  tuition = ok(await post('/items', item), 201).id;
  expectFailure(await post('/items', item), 409, 'NAME_TAKEN');
  const limited = { ...item, name: 'Exam', amount: '200.50', frequency: 'one_time', priority: 2, class_ids: [classes[9].id, classes[10].id] };
  exam = ok(await post('/items', limited), 201).id;
  const rows = await get('/items', cashier);
  assert.deepEqual(rows.map((row) => [row.name, row.amount, row.classes.map(({ name }) => name)]), [
    ['Tuition', '1500.00', []],
    ['Exam', '200.50', ['9A', '10A']],
  ]);
});

test('invoices follow classes, the cut-off day and one-time items, and repeat safely', async () => {
  const before = await get(`/invoices/preview?billingPeriodId=${periods[0].id}`);
  assert.deepEqual([before.lines, before.students, before.net, before.late], [6, 4, '6401.00', 1]);
  assert.deepEqual(await generate(0), { created: 6, students: 4 });
  // Acceptance test 5: twice makes no duplicates
  assert.deepEqual(await generate(0), { created: 0, students: 0 });
  // Two at once neither
  await Promise.all([generate(1), generate(1)]);
  assert.equal(await InvoiceLine.count({ where: { billing_period_id: periods[1].id } }), 5);

  // Acceptance test 13: only the linked classes, and only once
  const billed = await InvoiceLine.findAll({ where: { fee_item_id: exam } });
  assert.deepEqual(billed.map((line) => line.student_id).sort(), [students.Hodan, students.Sagal].sort());
  assert.deepEqual((await statement('Day16')).lines.map((line) => line.period.id), [periods[1].id]);
  assert.equal((await statement('Day15')).lines.length, 2);
});

let first;

test('acceptance 1 and 2: a partial payment, and cancelling it', async () => {
  first = await pay('Cali', '2500');
  assert.equal(first.receipt_no, `AAA-${now.getFullYear()}-000001`);
  assert.equal(first.amount, '2500.00');
  let of = await statement('Cali');
  assert.deepEqual(states(of).map((row) => row.slice(2)), [['1500.00', 'paid'], ['1000.00', 'partial']]);
  assert.equal(of.balance, '500.00');

  const cancel = (token, reason) => post(`/payments/${first.id}/cancel`, { reason }, token);
  expectFailure(await cancel(cashier, 'Wrong student chosen'), 403, 'FORBIDDEN');
  expectFailure(await cancel(admin, 'too short'), 400, 'LONG_REASON_REQUIRED');
  ok(await cancel(admin, 'Wrong student chosen'));
  expectFailure(await cancel(admin, 'Wrong student chosen'), 409, 'PAYMENT_CANCELLED');
  of = await statement('Cali');
  assert.deepEqual(states(of).map((row) => row.slice(2)), [['0.00', 'unpaid'], ['0.00', 'unpaid']]);
  assert.deepEqual([of.balance, of.payments[0].receipt_no, of.payments[0].status], ['3000.00', first.receipt_no, 'cancelled']);

  const receipt = await get(`/payments/${first.id}/receipt`);
  assert.deepEqual([receipt.status, receipt.amount, receipt.lines.map((line) => line.amount)], ['cancelled', '2500.00', ['1500.00', '1000.00']]);
});

test('acceptance 3: ten payments at once get ten consecutive numbers', async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () => payRaw({ student_id: students.Hodan, amount: 10 })));
  assert.deepEqual(results.map((res) => res.status), Array(10).fill(201));
  const numbers = results.map((res) => Number(res.body.receipt_no.slice(-6))).sort((a, b) => a - b);
  // The cancelled number 1 is not used again
  assert.deepEqual(numbers, Array.from({ length: 10 }, (_, index) => index + 2));
  assert.equal((await statement('Hodan')).balance, '3100.50');
});

test('acceptance 4: a retry returns the first payment, also when both arrive at once', async () => {
  const key = randomUUID();
  const body = { student_id: students.Sagal, amount: '100' };
  const both = await Promise.all([payRaw(body, { key }), payRaw(body, { key })]);
  assert.deepEqual(both.map((res) => res.status).sort(), [200, 201]);
  assert.deepEqual(both[0].body, both[1].body);
  assert.equal(await Payment.count({ where: { idempotency_key: key } }), 1);
  expectFailure(await payRaw({ ...body, amount: '101' }, { key }), 409, 'IDEMPOTENCY_CONFLICT');
  expectFailure(await payRaw(body, { key: null }), 400, 'IDEMPOTENCY_KEY_REQUIRED');
  expectFailure(await payRaw(body, { key: 'abc' }), 400, 'IDEMPOTENCY_KEY_REQUIRED');
});

test('wrong payments are refused and use up no receipt number', async () => {
  const before = await Payment.count();
  expectFailure(await payRaw({ student_id: students.Cali, amount: 0 }), 400, 'INVALID_AMOUNT');
  expectFailure(await payRaw({ student_id: students.Cali, amount: 5, method: 'gold' }), 400, 'REQUIRED');
  expectFailure(await payRaw({ student_id: students.Cali, amount: 5, paid_on: date(now.getFullYear() + 1, 1) }), 400, 'INVALID_PAYMENT_DATE');
  expectFailure(await payRaw({ student_id: 9999, amount: 5 }), 404, 'NOT_FOUND');
  assert.equal(await Payment.count(), before);
  const next = await pay('Cali', '0.50');
  assert.equal(Number(next.receipt_no.slice(-6)), before + 1);
});

test('what is paid too much is credit, and pays the next invoices by itself', async () => {
  const { id } = await pay('Day15', '4000', { method: 'bank', reference: 'TT-99' });
  assert.equal((await statement('Day15')).balance, '-1000.00');
  assert.deepEqual([(await get(`/payments/${id}/receipt`)).credit, (await get(`/payments/${id}/receipt`)).balance_after], ['1000.00', '-1000.00']);
  await generate(2);
  let of = await statement('Day15');
  assert.deepEqual([of.balance, of.lines[2].status, of.lines[2].paid], ['500.00', 'partial', '1000.00']);

  // Voiding a paid line frees its money for what is still open
  const voiding = (line, body, token = admin) => post(`/invoices/${line}/void`, body, token);
  const [line] = of.lines;
  expectFailure(await voiding(line.id, { reason: 'Absent that month' }, cashier), 403, 'FORBIDDEN');
  expectFailure(await voiding(line.id, { reason: 'short' }), 400, 'LONG_REASON_REQUIRED');
  ok(await voiding(line.id, { reason: 'Absent that month' }));
  expectFailure(await voiding(line.id, { reason: 'Absent that month' }), 409, 'INVOICE_VOID');
  of = await statement('Day15');
  assert.deepEqual([of.balance, ...of.lines.map(({ status }) => status)], ['-1000.00', 'void', 'paid', 'paid']);
  // Making invoices again does not bring a void one back; restoring does
  assert.equal((await generate(0)).created, 0);
  ok(await post(`/invoices/${line.id}/restore`));
  expectFailure(await post(`/invoices/${line.id}/restore`), 409, 'INVOICE_NOT_VOID');
  of = await statement('Day15');
  assert.deepEqual([of.balance, of.lines[0].status, of.lines[0].paid], ['500.00', 'partial', '1000.00']);
});

test('discounts count from their first to their last period, and only for new invoices', async () => {
  const body = { student_id: students.Sagal, type: 'percent', value: 50, reason: 'Orphan support', start_period_id: periods[2].id, end_period_id: periods[3].id };
  expectFailure(await post('/discounts', body, cashier), 403, 'FORBIDDEN');
  expectFailure(await post('/discounts', { ...body, value: 101 }), 400, 'INVALID_PERCENT');
  expectFailure(await post('/discounts', { ...body, type: 'fixed' }), 400, 'DISCOUNT_NEEDS_ITEM');
  expectFailure(await post('/discounts', { ...body, reason: '' }), 400, 'REASON_REQUIRED');
  expectFailure(await post('/discounts', { ...body, end_period_id: periods[1].id }), 400, 'INVALID_DATES');
  ok(await post('/discounts', body), 201);
  const { id } = ok(await post('/discounts', { ...body, type: 'fixed', value: 100, fee_item_id: tuition, end_period_id: '' }), 201);

  await generate(3);
  const nets = async () => (await statement('Sagal')).lines.filter((l) => l.item.name === 'Tuition').map((l) => l.net);
  // The third month was billed before the discount existed
  assert.deepEqual(await nets(), ['1500.00', '1500.00', '1500.00', '650.00']);
  await generate(4);
  ok(await post(`/discounts/${id}/stop`));
  await generate(5);
  assert.deepEqual((await nets()).slice(4), ['1400.00', '1500.00']);
  expectFailure(await api('delete', `/api/fees/billing-periods/${periods[3].id}`, admin), 409, 'RECORD_IN_USE');
  expectFailure(await api('delete', `/api/fees/items/${tuition}`, admin), 409, 'RECORD_IN_USE');
});

test('a wrong amount: undo what was not paid, correct it, make the invoices again', async () => {
  await generate(6);
  const lines = await InvoiceLine.count({ where: { billing_period_id: periods[6].id } });
  // Only Sagal pays everything, up to this month
  const { balance } = await statement('Sagal');
  await pay('Sagal', balance);
  const undo = { billing_period_id: periods[6].id, reason: 'Amount was wrong' };
  expectFailure(await post('/invoices/undo', undo, cashier), 403, 'FORBIDDEN');
  assert.deepEqual(ok(await post('/invoices/undo', undo)), { deleted: lines - 1, kept: 1 });
  ok(await api('patch', `/api/fees/items/${tuition}`, admin).send({ amount: '1600' }));
  assert.equal((await generate(6)).created, lines - 1);
  const billed = await InvoiceLine.findAll({ where: { billing_period_id: periods[6].id }, order: [['net', 'ASC']] });
  assert.deepEqual([...new Set(billed.map((line) => line.net))], ['1500.00', '1600.00']);
  // Earlier months keep what they were billed
  assert.equal((await statement('Cali')).lines[0].net, '1500.00');
});

test('the outstanding list and the reports add up', async () => {
  const list = await get('/outstanding?sort=amount', cashier);
  const owed = list.data.map((row) => Number(row.owed));
  assert.deepEqual(owed, [...owed].sort((a, b) => b - a));
  const cali = list.data.find((row) => row.id === students.Cali);
  assert.deepEqual([cali.owed, cali.class_name, cali.parent.phone], [(await statement('Cali')).balance, '8A', '+251915777001']);
  assert.equal(Number(list.totals.owed).toFixed(2), owed.reduce((a, b) => a + b, 0).toFixed(2));
  assert.deepEqual((await get(`/outstanding?classId=${classes[9].id}`)).data.map((row) => row.id), [students.Hodan]);
  assert.deepEqual((await get('/outstanding?q=cali')).data.map((row) => row.id), [students.Cali]);
  assert.equal((await get('/outstanding?months=24')).data.length, 0);

  const period = await get('/reports/period', cashier);
  const byClass = await get('/reports/by-class', cashier);
  const all = await InvoiceLine.findOne({
    attributes: [[db.fn('SUM', db.col('net')), 'net'], [db.fn('SUM', db.col('paid')), 'paid']],
    where: { status: ['unpaid', 'partial', 'paid'] },
    raw: true,
  });
  for (const { totals } of [period, byClass]) {
    assert.deepEqual([totals.net, totals.paid], [all.net, all.paid]);
    assert.equal(totals.outstanding, list.totals.owed);
  }
  assert.equal(period.rows.length, 12);
  const one = await get(`/reports/by-class?billingPeriodId=${periods[0].id}`);
  assert.deepEqual(one.rows.map((row) => [row.name, Number(row.students)]), [['8A', 2], ['9A', 1], ['10A', 1]]);

  const day = await get('/reports/daily', cashier);
  const valid = await Payment.findAll({ where: { status: 'valid' } });
  assert.equal(day.totals.total, valid.reduce((sum, row) => sum + Number(row.amount), 0).toFixed(2));
  assert.deepEqual([day.totals.bank, day.cancelled], ['4000.00', { payments: 1, total: '2500.00' }]);
  assert.equal(day.rows[0].name, 'cashier Test');

  for (const name of ['outstanding', 'daily', 'period', 'by-class']) {
    const res = await api('get', `/api/fees/reports/export?report=${name}&lang=en`, cashier).responseType('blob');
    assert.equal(res.status, 200);
    const [{ data }] = await readXlsx(res.body);
    assert.equal(data.at(-1)[0], 'Total');
    if (name === 'outstanding') assert.equal(data.at(-1)[5], Number(list.totals.owed));
  }
});

test('money never disappears: every payment is fully accounted for', async () => {
  const [payments, allocations, lines] = await Promise.all([Payment.findAll(), PaymentAllocation.findAll(), InvoiceLine.findAll()]);
  const cents = (rows, key) => rows.reduce((sum, row) => sum + Math.round(Number(row[key]) * 100), 0);
  const live = allocations.filter((row) => !row.reversed_at);
  for (const payment of payments) {
    const used = cents(live.filter((row) => row.payment_id === payment.id), 'amount');
    const expected = payment.status === 'valid' ? cents([payment], 'amount') : 0;
    assert.equal(used + cents([payment], 'unallocated'), expected, payment.receipt_no);
  }
  for (const line of lines) {
    assert.equal(cents(live.filter((row) => row.invoice_line_id === line.id), 'amount'), cents([line], 'paid'));
  }
});

test('acceptance 14: a parent sees the fees of their own child and changes nothing', async () => {
  const { parents } = ok(await api('get', `/api/students/${students.Cali}`, admin));
  const issued = ok(await api('post', `/api/parents/${parents[0].id}/login`, admin));
  await User.update({ must_change_password: false }, { where: { username: issued.username } });
  const parent = (await login('AAA', '0915777001', issued.temporaryPassword)).body.accessToken;

  const own = await statement('Cali', parent);
  assert.ok(own.lines.length && own.parent === null);
  assert.equal((await get(`/payments/${own.payments[0].id}/receipt`, parent)).student.id, students.Cali);
  expectFailure(await api('get', `/api/students/${students.Hodan}/statement`, parent), 404, 'NOT_FOUND');
  const foreign = await Payment.findOne({ where: { student_id: students.Hodan } });
  expectFailure(await api('get', `/api/fees/payments/${foreign.id}/receipt`, parent), 404, 'NOT_FOUND');
  for (const path of ['/payments', '/invoices']) {
    const { data } = await get(`${path}?pageSize=100`, parent);
    assert.deepEqual([...new Set(data.map((row) => row.student.id))], [students.Cali]);
  }
  expectFailure(await payRaw({ student_id: students.Cali, amount: 5 }, { token: parent }), 403, 'FORBIDDEN');
  for (const path of ['/outstanding', '/reports/daily', '/reports/export?report=daily', '/items', '/discounts', `/invoices/preview?billingPeriodId=${periods[0].id}`]) {
    expectFailure(await api('get', `/api/fees${path}`, parent), 403, 'FORBIDDEN');
  }
  const home = ok(await api('get', '/api/dashboard/overview', parent));
  assert.deepEqual(home.students.map(({ id, balance }) => [id, balance]), [[students.Cali, own.balance]]);
  assert.equal(home.fees, undefined);

  const teacher = await tokenFor('AAA', 'ahmed');
  expectFailure(await api('get', `/api/students/${students.Cali}/statement`, teacher), 403, 'FORBIDDEN');
});

test('the office dashboard shows today, the month and who is late', async () => {
  const { fees } = ok(await api('get', '/api/dashboard/overview', cashier));
  const day = await get('/reports/daily');
  assert.deepEqual([fees.collected_today, fees.collected_month], [day.totals.total, day.totals.total]);
  assert.ok(fees.top_overdue.length <= 5);
});

test('another school cannot reach any of it', async () => {
  const [line, payment] = await Promise.all([InvoiceLine.findOne(), Payment.findOne()]);
  const [discount] = await get('/discounts');
  const reason = 'Not my school at all';
  const period = { name: 'X', start_date: date(START, 9), end_date: date(START, 9, 30), due_date: date(START, 9, 10) };
  const attempts = [
    ['get', `/fees/billing-periods?yearId=${year.id}`],
    ['post', '/fees/billing-periods', { ...period, type: 'month', academic_year_id: year.id }],
    ['post', '/fees/billing-periods/generate', { academic_year_id: year.id, type: 'month' }],
    ['patch', `/fees/billing-periods/${periods[0].id}`, period],
    ['delete', `/fees/billing-periods/${periods[0].id}`],
    ['get', `/fees/items?yearId=${year.id}`],
    ['post', '/fees/items', { academic_year_id: year.id, name: 'X', amount: 1, frequency: 'monthly' }],
    ['patch', `/fees/items/${tuition}`, { amount: 1 }],
    ['delete', `/fees/items/${tuition}`],
    ['post', '/fees/discounts', { student_id: students.Cali, type: 'percent', value: 5, reason, start_period_id: periods[0].id }],
    ['post', `/fees/discounts/${discount.id}/stop`],
    ['post', `/fees/invoices/${line.id}/void`, { reason }],
    ['post', `/fees/invoices/${line.id}/restore`],
    ['get', `/fees/payments/${payment.id}/receipt`],
    ['post', `/fees/payments/${payment.id}/cancel`, { reason }],
    ['get', `/fees/reports/period?yearId=${year.id}`],
    ['get', `/fees/reports/by-class?billingPeriodId=${periods[0].id}`],
    ['get', `/students/${students.Cali}/statement`],
  ];
  for (const [method, path, body] of attempts) {
    expectFailure(await api(method, `/api${path}`, otherAdmin).send(body), 404, 'NOT_FOUND');
  }
  expectFailure(await payRaw({ student_id: students.Cali, amount: 5 }, { token: otherAdmin }), 404, 'NOT_FOUND');
  await AcademicYear.create({ record_client_id: other.id, name: 'B', start_date: date(START, 9), end_date: date(START + 1, 6), is_active: true });
  expectFailure(await post('/invoices/generate', { billing_period_id: periods[0].id }, otherAdmin), 404, 'NOT_FOUND');
  for (const path of ['/outstanding', '/payments', '/invoices']) assert.equal((await get(path, otherAdmin)).meta.total, 0);
});

test('the school sets its receipt prefix and cut-off day', async () => {
  const save = (body) => api('patch', '/api/school', admin).send(body);
  expectFailure(await save({ receipt_prefix: 'a b' }), 400, 'INVALID_RECEIPT_PREFIX');
  expectFailure(await save({ billing_cutoff_day: 0 }), 400, 'REQUIRED');
  ok(await save({ receipt_prefix: 'jhs', billing_cutoff_day: 16 }));
  assert.match((await pay('Cali', 1)).receipt_no, /^JHS-\d{4}-0000\d\d$/);
  // Day16 is now in time for the first month
  assert.equal((await generate(0)).created, 1);
});

test('fees leave a trail with names', async () => {
  const { data } = ok(await api('get', '/api/audit?pageSize=100', admin));
  const actions = new Set(data.map((row) => row.action));
  for (const action of ['payment.create', 'payment.cancel', 'invoice.generate', 'invoice.void', 'invoice.restore', 'invoice.undo', 'discount.create', 'discount.change', 'fee.item.change', 'fee.item.create', 'fee.period.create', 'fee.report.export']) {
    assert.ok(actions.has(action), action);
  }
  assert.equal(data.find((row) => row.action === 'payment.cancel').target, first.receipt_no);
  expectFailure(await api('delete', `/api/students/${students.Cali}`, admin), 409, 'RECORD_IN_USE');
});
