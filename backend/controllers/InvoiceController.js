const express = require('express');
const { Op, fn, col } = require('sequelize');
const BillingPeriod = require('../models/BillingPeriod');
const Class = require('../models/Class');
const FeeItem = require('../models/FeeItem');
const InvoiceLine = require('../models/InvoiceLine');
const Student = require('../models/Student');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { requireActiveYear, idsOf, visibleStudentWhere } = require('../utils/academicHelpers');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const {
  OPEN,
  UNTOUCHED,
  spendCredit,
  reverseAllocations,
  discountsIn,
  priceOf,
  planInvoices,
} = require('../utils/feeHelpers');
const { toCents, fromCents } = require('../utils/money');
const { inEnrollmentLock: inSchoolLock } = require('../utils/studentHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const route = express.Router();

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  billingPeriodId: fields.optionalId,
  classId: fields.optionalId,
  studentId: fields.optionalId,
  status: z.preprocess(
    (value) => value || undefined,
    z.enum(['open', 'unpaid', 'partial', 'paid', 'void']).optional()
  ),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
const AMOUNTS = ['gross', 'discount', 'net', 'paid'];

route.get('/', verifyRoles(Roles.fee_invoiceViewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { page, pageSize, q, ...filters } = parse(listSchema, req.query);
  const where = {};
  if (filters.billingPeriodId) where.billing_period_id = filters.billingPeriodId;
  if (filters.classId) where.class_id = filters.classId;
  if (filters.studentId) where.student_id = filters.studentId;
  if (filters.status) where.status = filters.status === 'open' ? OPEN : filters.status;

  const contains = { [Op.substring]: q };
  const matches = q ? { [Op.or]: [{ full_name: contains }, { student_code: contains }] } : {};
  const student = {
    model: Student,
    as: 'student',
    attributes: ['id', 'full_name', 'student_code'],
    required: true,
    where: { [Op.and]: [await visibleStudentWhere(req), matches] },
  };
  const [{ rows, count }, totals] = await Promise.all([
    scoped(InvoiceLine, schoolId).findAndCountAll({
      where,
      include: [
        student,
        { model: FeeItem, as: 'item', attributes: ['id', 'name'] },
        { model: BillingPeriod, as: 'period', attributes: ['id', 'name'] },
        { model: Class, as: 'class', attributes: ['id', 'name'] },
      ],
      order: [
        [{ model: Student, as: 'student' }, 'full_name', 'ASC'],
        ['id', 'ASC'],
      ],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
    scoped(InvoiceLine, schoolId).findOne({
      where: { [Op.and]: [where, { status: { [Op.ne]: 'void' } }] },
      attributes: AMOUNTS.map((name) => [fn('SUM', col(`InvoiceLine.${name}`)), name]),
      include: [{ ...student, attributes: [] }],
      raw: true,
    }),
  ]);
  return res.json({
    data: rows,
    meta: { page, pageSize, total: count },
    totals: Object.fromEntries(AMOUNTS.map((name) => [name, totals?.[name] ?? '0.00'])),
  });
});

//#region the invoices of a period
async function findPeriod(req, id) {
  const schoolId = req.tenant.clientId;
  const year = await requireActiveYear(schoolId);
  const period = await scoped(BillingPeriod, schoolId).findByPk(id);
  if (!period) throw notFound();
  if (period.academic_year_id !== year.id) throw fail('PERIOD_NOT_IN_ACTIVE_YEAR');
  return period;
}

const sum = (lines, key) => fromCents(lines.reduce((total, line) => total + toCents(line[key]), 0));

/** What "generate" would do now, without doing it. */
route.get('/preview', verifyRoles(Roles.fee_generateRoles), async (req, res) => {
  const { billingPeriodId } = parse(z.object({ billingPeriodId: fields.id }), req.query);
  const period = await findPeriod(req, billingPeriodId);
  const { lines, items, existing, late, withoutClass } = await planInvoices(req.tenant.school, period);
  return res.json({
    lines: lines.length,
    students: idsOf(lines, 'student_id').length,
    discount: sum(lines, 'discount'),
    net: sum(lines, 'net'),
    existing,
    late,
    without_class: withoutClass,
    items: items.map(({ id, name }) => {
      const own = lines.filter((line) => line.fee_item_id === id);
      return { id, name, lines: own.length, net: sum(own, 'net') };
    }),
  });
});

/** Safe to repeat: lines that exist are skipped, new students are added. */
route.post('/generate', verifyRoles(Roles.fee_generateRoles), async (req, res) => {
  const { billing_period_id: periodId } = parse(z.object({ billing_period_id: fields.id }), req.body);
  const schoolId = req.tenant.clientId;
  const period = await findPeriod(req, periodId);
  const result = await inSchoolLock(schoolId, async (transaction, school) => {
    const { lines } = await planInvoices(school, period, transaction);
    const students = idsOf(lines, 'student_id');
    if (lines.length) {
      const rows = lines.map((line) => ({ ...line, added_by: req.user.id }));
      await InvoiceLine.bulkCreate(rows, { transaction });
      await spendCredit(schoolId, students, transaction);
      const newValue = { invoices: lines.length, students: students.length, amount: sum(lines, 'net') };
      await audit(
        req,
        { action: 'invoice.generate', entity: 'billing_period', entityId: period.id, newValue },
        { transaction }
      );
    }
    return { created: lines.length, students: students.length };
  });
  return res.status(201).json(result);
});

/**
 * Takes back invoices made by mistake, for example with a wrong amount. Only
 * lines no payment ever touched; the others must be voided one by one.
 */
route.post('/undo', verifyRoles(Roles.fee_cancelRoles), async (req, res) => {
  const input = parse(
    z.object({ billing_period_id: fields.id, fee_item_id: fields.optionalId, reason: fields.longReason }),
    req.body
  );
  const schoolId = req.tenant.clientId;
  const period = await findPeriod(req, input.billing_period_id);
  const item = input.fee_item_id ? await scoped(FeeItem, schoolId).findByPk(input.fee_item_id) : null;
  if (input.fee_item_id && !item) throw notFound();

  const result = await inSchoolLock(schoolId, async (transaction) => {
    const lines = scoped(InvoiceLine, schoolId);
    const about = {
      billing_period_id: period.id,
      status: { [Op.ne]: 'void' },
      ...(item && { fee_item_id: item.id }),
    };
    const deleted = await lines.destroy({ where: { [Op.and]: [about, UNTOUCHED] }, transaction });
    const kept = await lines.count({ where: about, transaction });
    if (deleted) {
      await audit(
        req,
        {
          action: 'invoice.undo',
          entity: 'billing_period',
          entityId: period.id,
          oldValue: { invoices: deleted, fee_item: item?.name },
          newValue: { reason: input.reason },
        },
        { transaction }
      );
    }
    return { deleted, kept };
  });
  return res.json(result);
});
//#endregion

//#region one line
const describe = (line) => ({ fee_item: line.item.name, period: line.period.name, amount: line.net });

/** Runs `work(line, transaction)` on one line, then settles the student's credit. */
async function changeLine(req, work) {
  const schoolId = req.tenant.clientId;
  await inSchoolLock(schoolId, async (transaction) => {
    const line = await scoped(InvoiceLine, schoolId).findByPk(req.params.id, {
      include: [
        { model: FeeItem, as: 'item' },
        { model: BillingPeriod, as: 'period' },
      ],
      transaction,
    });
    if (!line) throw notFound();
    await work(line, transaction);
    await spendCredit(schoolId, [line.student_id], transaction);
  });
}

/** Money already paid for it becomes the student's credit. */
route.post('/:id/void', verifyRoles(Roles.fee_cancelRoles), async (req, res) => {
  const { reason } = parse(z.object({ reason: fields.longReason }), req.body);
  await changeLine(req, async (line, transaction) => {
    if (line.status === 'void') throw fail('INVOICE_VOID');
    await reverseAllocations(req.tenant.clientId, { invoice_line_id: line.id }, new Date(), transaction);
    await InvoiceLine.update({ status: 'void', void_reason: reason }, { where: { id: line.id }, transaction });
    await audit(
      req,
      {
        action: 'invoice.void',
        entity: 'student',
        entityId: line.student_id,
        oldValue: describe(line),
        newValue: { reason },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

/** Bills a void line again, at today's amount and discounts. */
route.post('/:id/restore', verifyRoles(Roles.fee_cancelRoles), async (req, res) => {
  await changeLine(req, async (line, transaction) => {
    if (line.status !== 'void') throw fail('INVOICE_NOT_VOID');
    const discounts = await discountsIn(req.tenant.clientId, line.period, [line.student_id], transaction);
    const price = priceOf(line.item, line.student_id, discounts);
    await line.update({ ...price, due_date: line.period.due_date, void_reason: null }, { transaction });
    await audit(
      req,
      { action: 'invoice.restore', entity: 'student', entityId: line.student_id, newValue: describe(line) },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

module.exports = route;
