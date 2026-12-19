const { Op, literal, QueryTypes } = require('sequelize');
const db = require('../database');
const BillingPeriod = require('../models/BillingPeriod');
const Enrollment = require('../models/Enrollment');
const FeeItem = require('../models/FeeItem');
const FeeItemClass = require('../models/FeeItemClass');
const InvoiceLine = require('../models/InvoiceLine');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Payment = require('../models/Payment');
const PaymentAllocation = require('../models/PaymentAllocation');
const Student = require('../models/Student');
const StudentDiscount = require('../models/StudentDiscount');
const { today, idsOf, viewerOf } = require('./academicHelpers');
const { addDays } = require('./billingCalendar');
const { forbidden } = require('./errors');
const { toCents, fromCents, discountFor, allocate, lineStatus } = require('./money');
const { scoped } = require('./tenantScope');

const OPEN = ['unpaid', 'partial'];
const FREQUENCY_OF = { month: 'monthly', term: 'termly' };

/** For school-wide figures: parents hold some fee permissions, for their own children only. */
const officeOnly = (req, res, next) => {
  if (viewerOf(req) !== 'office') throw forbidden();
  next();
};

const add = (map, key, cents) => map.set(key, (map.get(key) ?? 0) + cents);

//#region what a student owes
/** Open lines of these students, in the order they are paid (BR-05). */
const openLines = (schoolId, studentIds, transaction) =>
  scoped(InvoiceLine, schoolId).findAll({
    where: { student_id: studentIds, status: OPEN },
    include: [
      { model: BillingPeriod, as: 'period' },
      { model: FeeItem, as: 'item' },
    ],
    order: [
      [{ model: BillingPeriod, as: 'period' }, 'start_date', 'ASC'],
      [{ model: FeeItem, as: 'item' }, 'priority', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  });

/** Student id to what they owe, in cents. Below zero: they have credit. */
async function balancesOf(schoolId, studentIds, transaction) {
  const balances = new Map(studentIds.map((id) => [id, 0]));
  if (!studentIds.length) return balances;
  const [lines, payments] = await Promise.all([
    scoped(InvoiceLine, schoolId).findAll({ where: { student_id: studentIds, status: OPEN }, transaction }),
    scoped(Payment, schoolId).findAll({
      where: { student_id: studentIds, status: 'valid', unallocated: { [Op.gt]: 0 } },
      transaction,
    }),
  ]);
  for (const line of lines) add(balances, line.student_id, toCents(line.net) - toCents(line.paid));
  for (const payment of payments) add(balances, payment.student_id, -toCents(payment.unallocated));
  return balances;
}
//#endregion

//#region moving money (always inside the school's lock)
const setPaid = (line, cents, transaction) =>
  line.update({ paid: fromCents(cents), status: lineStatus(toCents(line.net), cents) }, { transaction });

/**
 * Uses the unspent part of payments for open lines, oldest first. Recording a
 * payment, new invoices and reversals all end here, so credit never waits
 * while something is owed.
 */
async function spendCredit(schoolId, studentIds, transaction) {
  const payments = await scoped(Payment, schoolId).findAll({
    where: { student_id: studentIds, status: 'valid', unallocated: { [Op.gt]: 0 } },
    order: [['id', 'ASC']],
    transaction,
  });
  if (!payments.length) return;
  const lines = await openLines(schoolId, idsOf(payments, 'student_id'), transaction);
  for (const payment of payments) {
    const own = lines.filter((line) => line.student_id === payment.student_id);
    const { parts, rest } = allocate(toCents(payment.unallocated), own);
    if (!parts.length) continue;
    for (const { line, cents } of parts) {
      await scoped(PaymentAllocation, schoolId).create(
        { payment_id: payment.id, invoice_line_id: line.id, amount: fromCents(cents) },
        { transaction }
      );
      await setPaid(line, toCents(line.paid) + cents, transaction);
    }
    await payment.update({ unallocated: fromCents(rest) }, { transaction });
  }
}

/** Gives the money of one payment, or of one invoice line, back as credit. */
async function reverseAllocations(schoolId, where, reversedAt, transaction) {
  const allocations = await scoped(PaymentAllocation, schoolId).findAll({
    where: { ...where, reversed_at: null },
    transaction,
  });
  for (const allocation of allocations) {
    const cents = toCents(allocation.amount);
    // Read again each time: several allocations can belong to one line
    const line = await InvoiceLine.findByPk(allocation.invoice_line_id, { transaction });
    const payment = await Payment.findByPk(allocation.payment_id, { transaction });
    await setPaid(line, toCents(line.paid) - cents, transaction);
    await payment.update({ unallocated: fromCents(toCents(payment.unallocated) + cents) }, { transaction });
    await allocation.update({ reversed_at: reversedAt }, { transaction });
  }
}

/** The next receipt number, e.g. JIG-2026-000001. Never given out twice (BR-06). */
async function nextReceiptNumber(school, transaction) {
  const year = Number(today().slice(0, 4));
  const replacements = { school: school.id, year };
  await db.query(
    `INSERT INTO ReceiptCounters (record_client_id, year, last_number) VALUES (:school, :year, 1)
     ON DUPLICATE KEY UPDATE last_number = last_number + 1`,
    { replacements, transaction }
  );
  const [{ last_number: number }] = await db.query(
    'SELECT last_number FROM ReceiptCounters WHERE record_client_id = :school AND year = :year FOR UPDATE',
    { replacements, transaction, type: QueryTypes.SELECT }
  );
  return `${school.receipt_prefix || school.code}-${year}-${String(number).padStart(6, '0')}`;
}
//#endregion

//#region making invoices
/** Discounts of these students that count in this period. */
async function discountsIn(schoolId, period, studentIds, transaction) {
  const discounts = await scoped(StudentDiscount, schoolId).findAll({
    where: { student_id: studentIds, is_active: true },
    include: [
      { model: BillingPeriod, as: 'start_period' },
      { model: BillingPeriod, as: 'end_period' },
    ],
    transaction,
  });
  return discounts.filter(
    ({ start_period: start, end_period: end }) =>
      start.start_date <= period.start_date && (!end || period.start_date <= end.end_date)
  );
}

/** gross, discount, net and status of a new line. */
function priceOf(item, studentId, discounts) {
  const gross = toCents(item.amount);
  const own = discounts.filter((d) => d.student_id === studentId && [null, item.id].includes(d.fee_item_id));
  const discount = discountFor(gross, own);
  return {
    gross: fromCents(gross),
    discount: fromCents(discount),
    net: fromCents(gross - discount),
    paid: '0.00',
    status: lineStatus(gross - discount, 0),
  };
}

/**
 * The lines a period still needs (BR-02, BR-03). Lines that exist are left out,
 * also void ones. A one-time item is billed once per student, in the first
 * period that is billed.
 */
async function planInvoices(school, period, transaction) {
  const schoolId = school.id;
  const [students, places, items] = await Promise.all([
    scoped(Student, schoolId).findAll({ where: { status: 'active' }, order: [['id', 'ASC']], transaction }),
    scoped(Enrollment, schoolId).findAll({
      where: { academic_year_id: period.academic_year_id, status: 'active' },
      transaction,
    }),
    scoped(FeeItem, schoolId).findAll({
      where: {
        academic_year_id: period.academic_year_id,
        is_active: true,
        frequency: [FREQUENCY_OF[period.type], 'one_time'],
      },
      order: [
        ['priority', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction,
    }),
  ]);
  const itemIds = idsOf(items, 'id');
  const oneTimeIds = items.filter(({ frequency }) => frequency === 'one_time').map(({ id }) => id);
  const [limits, existing] = await Promise.all([
    scoped(FeeItemClass, schoolId).findAll({ where: { fee_item_id: itemIds }, transaction }),
    scoped(InvoiceLine, schoolId).findAll({
      where: { fee_item_id: itemIds, [Op.or]: [{ billing_period_id: period.id }, { fee_item_id: oneTimeIds }] },
      attributes: ['student_id', 'fee_item_id', 'billing_period_id'],
      raw: true,
      transaction,
    }),
  ]);

  const cutoff = addDays(period.start_date, school.billing_cutoff_day - 1);
  const billable = students.filter(({ admission_date: admitted }) => admitted <= cutoff);
  const discounts = await discountsIn(schoolId, period, idsOf(billable, 'id'), transaction);
  const discountsOf = Map.groupBy(discounts, (discount) => discount.student_id);
  const classOf = new Map(places.map((place) => [place.student_id, place.class_id]));
  const classesOf = Map.groupBy(limits, (limit) => limit.fee_item_id);
  const billed = new Set(existing.map((line) => `${line.student_id}:${line.fee_item_id}`));

  const lines = [];
  for (const student of billable) {
    const classId = classOf.get(student.id) ?? null;
    for (const item of items) {
      const only = classesOf.get(item.id);
      if (only && !only.some((limit) => limit.class_id === classId)) continue;
      if (billed.has(`${student.id}:${item.id}`)) continue;
      lines.push({
        record_client_id: schoolId,
        student_id: student.id,
        fee_item_id: item.id,
        billing_period_id: period.id,
        class_id: classId,
        due_date: period.due_date,
        ...priceOf(item, student.id, discountsOf.get(student.id) ?? []),
      });
    }
  }
  return {
    lines,
    items,
    existing: existing.filter((line) => line.billing_period_id === period.id).length,
    late: students.length - billable.length,
    withoutClass: billable.filter(({ id }) => !classOf.has(id)).length,
  };
}

/** Lines no payment ever touched. Only these may be taken back. */
const UNTOUCHED = { id: { [Op.notIn]: literal('(SELECT invoice_line_id FROM PaymentAllocations)') } };
//#endregion

/** Student id to the parent to call or message: { name, phone }. */
async function mainParents(schoolId, studentIds) {
  if (!studentIds.length) return new Map();
  const links = await scoped(ParentStudent, schoolId).findAll({
    where: { student_id: studentIds },
    include: [{ model: Parent, as: 'parent' }],
    order: [
      ['is_primary', 'ASC'],
      ['id', 'DESC'],
    ],
  });
  // The last one wins: the main parent
  return new Map(links.map(({ student_id: id, parent }) => [id, { name: parent.full_name, phone: parent.phone }]));
}

module.exports = {
  OPEN,
  UNTOUCHED,
  officeOnly,
  openLines,
  balancesOf,
  spendCredit,
  reverseAllocations,
  nextReceiptNumber,
  discountsIn,
  priceOf,
  planInvoices,
  mainParents,
};
