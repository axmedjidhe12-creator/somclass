// School-wide money figures. Every query is limited to one school by :school.
const { QueryTypes } = require('sequelize');
const db = require('../database');
const { today, activeYear, idsOf } = require('./academicHelpers');
const { mainParents } = require('./feeHelpers');
const { toCents, fromCents } = require('./money');

const METHODS = ['cash', 'bank', 'mobile_money'];
const select = (sql, replacements) => db.query(sql, { replacements, type: QueryTypes.SELECT });
const sumOf = (rows, key) => fromCents(rows.reduce((total, row) => total + toCents(row[key]), 0));

const AMOUNTS = `
  COUNT(DISTINCT l.student_id) students,
  COALESCE(SUM(l.gross), 0) gross,
  COALESCE(SUM(l.discount), 0) discount,
  COALESCE(SUM(l.net), 0) net,
  COALESCE(SUM(l.paid), 0) paid,
  COALESCE(SUM(l.net - l.paid), 0) outstanding`;
const AMOUNT_KEYS = ['gross', 'discount', 'net', 'paid', 'outstanding'];

const withTotals = (rows) => ({
  rows,
  totals: Object.fromEntries(AMOUNT_KEYS.map((key) => [key, sumOf(rows, key)])),
});

const SORTS = { amount: 'owed DESC', months: 'overdue_periods DESC, owed DESC', name: 's.full_name ASC' };

/**
 * Students who owe money, also former ones. `months` counts the billing
 * periods that are past their due date.
 */
async function outstanding(schoolId, { q = '', classId = null, months = 0, sort = 'amount' } = {}) {
  const year = await activeYear(schoolId);
  const rows = await select(
    `SELECT s.id, s.full_name, s.student_code, s.status, c.id class_id, c.name class_name,
       SUM(l.net - l.paid) owed,
       SUM(IF(l.due_date < :today, l.net - l.paid, 0)) overdue,
       COUNT(DISTINCT IF(l.due_date < :today, l.billing_period_id, NULL)) overdue_periods
     FROM InvoiceLines l
     JOIN Students s ON s.id = l.student_id
     LEFT JOIN Enrollments e ON e.student_id = s.id AND e.status = 'active' AND e.academic_year_id = :year
     LEFT JOIN Classes c ON c.id = e.class_id
     WHERE l.record_client_id = :school AND l.status IN ('unpaid', 'partial')
       AND (:classId IS NULL OR c.id = :classId)
       AND (INSTR(s.full_name, :q) OR INSTR(s.student_code, :q))
     GROUP BY s.id, s.full_name, s.student_code, s.status, c.id, c.name
     HAVING overdue_periods >= :months
     ORDER BY ${SORTS[sort]}, s.id`,
    { school: schoolId, year: year?.id ?? 0, today: today(), q, classId, months }
  );
  return {
    rows: rows.map((row) => ({ ...row, overdue_periods: Number(row.overdue_periods) })),
    totals: { owed: sumOf(rows, 'owed'), overdue: sumOf(rows, 'overdue') },
  };
}

/** Adds the parent to call or message to each row. */
async function withParents(schoolId, rows) {
  const parents = await mainParents(schoolId, idsOf(rows, 'id'));
  return rows.map((row) => ({ ...row, parent: parents.get(row.id) ?? null }));
}

/** Money received between two dates, by the person who took it and how. */
async function collections(schoolId, from, to) {
  const rows = await select(
    `SELECT p.received_by id, TRIM(CONCAT(u.first_name, ' ', u.last_name)) name, p.method, p.status,
       COUNT(*) payments, SUM(p.amount) amount
     FROM Payments p JOIN Users u ON u.id = p.received_by
     WHERE p.record_client_id = :school AND p.paid_on BETWEEN :from AND :to
     GROUP BY p.received_by, u.first_name, u.last_name, p.method, p.status
     ORDER BY name, p.received_by`,
    { school: schoolId, from, to }
  );
  const valid = rows.filter((row) => row.status === 'valid');
  const cancelled = rows.filter((row) => row.status === 'cancelled');
  const count = (some) => some.reduce((total, row) => total + Number(row.payments), 0);
  const summary = (some) => ({
    ...Object.fromEntries(METHODS.map((method) => [method, sumOf(some.filter((row) => row.method === method), 'amount')])),
    payments: count(some),
    total: sumOf(some, 'amount'),
  });
  return {
    from,
    to,
    rows: idsOf(valid, 'id').map((id) => {
      const own = valid.filter((row) => row.id === id);
      return { id, name: own[0].name, ...summary(own) };
    }),
    totals: summary(valid),
    cancelled: { payments: count(cancelled), total: sumOf(cancelled, 'amount') },
  };
}

/** Expected, discount, collected and outstanding of each billing period. */
const byPeriod = async (schoolId, yearId) =>
  withTotals(
    await select(
      `SELECT b.id, b.name, b.start_date, b.end_date, b.due_date, ${AMOUNTS}
       FROM BillingPeriods b LEFT JOIN InvoiceLines l ON l.billing_period_id = b.id AND l.status <> 'void'
       WHERE b.record_client_id = :school AND b.academic_year_id = :year
       GROUP BY b.id, b.name, b.start_date, b.end_date, b.due_date
       ORDER BY b.start_date, b.id`,
      { school: schoolId, year: yearId }
    )
  );

/** The same by class: the one the student was in when billed. */
const byClass = async (schoolId, yearId, periodId = null) =>
  withTotals(
    await select(
      `SELECT c.id, c.name, ${AMOUNTS}
       FROM InvoiceLines l
       JOIN BillingPeriods b ON b.id = l.billing_period_id
       LEFT JOIN Classes c ON c.id = l.class_id
       WHERE l.record_client_id = :school AND l.status <> 'void' AND b.academic_year_id = :year
         AND (:period IS NULL OR b.id = :period)
       GROUP BY c.id, c.name, c.grade_level
       ORDER BY c.grade_level, c.name`,
      { school: schoolId, year: yearId, period: periodId }
    )
  );

/** The figures on the dashboard of whoever may see the fee reports. */
async function feeOverview(schoolId, year) {
  const now = today();
  const [received, owed, periods] = await Promise.all([
    collections(schoolId, `${now.slice(0, 8)}01`, now),
    outstanding(schoolId, { sort: 'months' }),
    year ? byPeriod(schoolId, year.id) : { rows: [] },
  ]);
  const { totals: day } = await collections(schoolId, now, now);
  const current = periods.rows.find((row) => row.start_date <= now && now <= row.end_date && Number(row.net));
  return {
    collected_today: day.total,
    collected_month: received.totals.total,
    outstanding: owed.totals.owed,
    overdue: owed.totals.overdue,
    period: current ? { name: current.name, net: current.net, paid: current.paid } : null,
    top_overdue: owed.rows
      .filter((row) => row.overdue_periods)
      .slice(0, 5)
      .map(({ id, full_name, class_name, overdue, overdue_periods }) => ({
        id,
        full_name,
        class_name,
        overdue,
        overdue_periods,
      })),
  };
}

module.exports = { METHODS, SORTS, outstanding, withParents, collections, byPeriod, byClass, feeOverview };
