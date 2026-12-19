// What a school charges, when, and who pays less: billing periods, fee items
// and student discounts. Changes here only affect invoices made later.
const express = require('express');
const { fn, col } = require('sequelize');
const db = require('../database');
const AcademicYear = require('../models/AcademicYear');
const BillingPeriod = require('../models/BillingPeriod');
const Class = require('../models/Class');
const FeeItem = require('../models/FeeItem');
const FeeItemClass = require('../models/FeeItemClass');
const InvoiceLine = require('../models/InvoiceLine');
const Student = require('../models/Student');
const StudentDiscount = require('../models/StudentDiscount');
const Term = require('../models/Term');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { activeYear, nameOfUser } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { addDays, monthsBetween } = require('../utils/billingCalendar');
const { fail, notFound } = require('../utils/errors');
const { OPEN } = require('../utils/feeHelpers');
const { inEnrollmentLock: inSchoolLock } = require('../utils/studentHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const findOwn = async (Model, req, id, options) => {
  const row = await scoped(Model, req.tenant.clientId).findByPk(id, options);
  if (!row) throw notFound();
  return row;
};

/** The year asked for, else the active one; null when there is none. */
const yearOf = (req) => {
  const { yearId } = parse(z.object({ yearId: fields.optionalId }), req.query);
  return yearId ? findOwn(AcademicYear, req, yearId) : activeYear(req.tenant.clientId);
};

/** Id in `column` to its number of invoice lines. */
async function countLines(schoolId, column) {
  const rows = await scoped(InvoiceLine, schoolId).findAll({
    attributes: [column, [fn('COUNT', col('id')), 'lines']],
    group: [column],
    raw: true,
  });
  return new Map(rows.map((row) => [row[column], Number(row.lines)]));
}

//#region billing periods
const periods = express.Router();

const periodFields = {
  name: fields.text(40),
  start_date: fields.date,
  end_date: fields.date,
  due_date: fields.date,
};

/** Inside its year, due after it starts, and not over another of its type. */
async function assertPeriod(period, year, transaction) {
  if (period.start_date > period.end_date) throw fail('INVALID_DATES');
  if (period.due_date < period.start_date) throw fail('INVALID_DUE_DATE');
  if (period.start_date < year.start_date || period.end_date > year.end_date) throw fail('PERIOD_OUTSIDE_YEAR');
  const others = await scoped(BillingPeriod, year.record_client_id).findAll({
    where: { academic_year_id: year.id, type: period.type },
    transaction,
  });
  const overlaps = (other) => other.start_date <= period.end_date && other.end_date >= period.start_date;
  if (others.some((other) => other.id !== period.id && overlaps(other))) throw fail('PERIODS_OVERLAP');
}

periods.get('/', verifyRoles(Roles.fee_structureViewRoles), async (req, res) => {
  const year = await yearOf(req);
  if (!year) return res.json([]);
  const [rows, lines] = await Promise.all([
    scoped(BillingPeriod, req.tenant.clientId).findAll({
      where: { academic_year_id: year.id },
      order: [
        ['start_date', 'ASC'],
        ['id', 'ASC'],
      ],
    }),
    countLines(req.tenant.clientId, 'billing_period_id'),
  ]);
  return res.json(rows.map((row) => ({ ...row.toJSON(), invoices: lines.get(row.id) ?? 0 })));
});

periods.post('/', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const schema = z.object({ ...periodFields, academic_year_id: fields.id, type: z.enum(['month', 'term'], 'REQUIRED') });
  const input = parse(schema, req.body);
  const year = await findOwn(AcademicYear, req, input.academic_year_id);
  const period = await inSchoolLock(req.tenant.clientId, async (transaction) => {
    await assertPeriod(input, year, transaction);
    const created = await scoped(BillingPeriod, req.tenant.clientId).create(input, { transaction });
    const { name, start_date, end_date, due_date } = input;
    const newValue = { name, start_date, end_date, due_date };
    await audit(
      req,
      { action: 'fee.period.create', entity: 'billing_period', entityId: created.id, newValue },
      { transaction }
    );
    return created;
  });
  return res.status(201).json({ id: period.id });
});

/** All periods of a year at once. What already exists is left alone. */
periods.post('/generate', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = parse(
    z.object({
      academic_year_id: fields.id,
      type: z.enum(['month', 'term'], 'REQUIRED'),
      calendar: z.enum(['gregorian', 'ethiopian']).default('gregorian'),
      // Day of the period on which payment is due
      due_day: z.coerce.number('REQUIRED').int('REQUIRED').min(1, 'REQUIRED').max(30, 'REQUIRED').default(10),
      lang: z.enum(['so', 'en']).default('so'),
    }),
    req.body
  );
  const year = await findOwn(AcademicYear, req, input.academic_year_id);
  const added = await inSchoolLock(schoolId, async (transaction) => {
    const where = { academic_year_id: year.id };
    const existing = await scoped(BillingPeriod, schoolId).findAll({ where, transaction });
    const wanted =
      input.type === 'month'
        ? monthsBetween(year.start_date, year.end_date, input.calendar, input.lang)
        : (await scoped(Term, schoolId).findAll({ where, order: [['start_date', 'ASC']], transaction })).map(
            ({ id, name, start_date, end_date }) => ({ term_id: id, name, start_date, end_date })
          );
    const clashes = (period) =>
      existing.some(
        (other) =>
          other.name.toLowerCase() === period.name.toLowerCase() ||
          (other.type === input.type && other.start_date <= period.end_date && other.end_date >= period.start_date)
      );
    const missing = wanted.filter((period) => !clashes(period));
    for (const period of missing) {
      const due = addDays(period.start_date, input.due_day - 1);
      await scoped(BillingPeriod, schoolId).create(
        {
          ...period,
          academic_year_id: year.id,
          type: input.type,
          due_date: due > period.end_date ? period.end_date : due,
        },
        { transaction }
      );
    }
    if (missing.length) {
      const newValue = { periods: missing.length, start_period: missing[0].name, end_period: missing.at(-1).name };
      await audit(req, { action: 'fee.period.create', entity: 'year', entityId: year.id, newValue }, { transaction });
    }
    return missing.length;
  });
  return res.status(201).json({ added });
});

periods.patch('/:id', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const input = parse(z.object(periodFields), req.body);
  const schoolId = req.tenant.clientId;
  const { id } = await findOwn(BillingPeriod, req, req.params.id);
  await inSchoolLock(schoolId, async (transaction) => {
    const period = await BillingPeriod.findByPk(id, { transaction });
    const year = await AcademicYear.findByPk(period.academic_year_id, { transaction });
    const difference = changes(period, input);
    if (!difference) return;
    period.set(input);
    await assertPeriod(period, year, transaction);
    await period.save({ transaction });
    // More time to pay also counts for invoices that were already made
    await scoped(InvoiceLine, schoolId).update(
      { due_date: input.due_date },
      { where: { billing_period_id: id, status: OPEN }, transaction }
    );
    await audit(
      req,
      { action: 'fee.period.update', entity: 'billing_period', entityId: id, ...difference },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

periods.delete('/:id', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const period = await findOwn(BillingPeriod, req, req.params.id);
  // Invoices and discounts hold it back
  await period.destroy();
  await audit(req, {
    action: 'fee.period.delete',
    entity: 'billing_period',
    entityId: period.id,
    oldValue: { name: period.name },
  });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

//#region fee items
const items = express.Router();

const itemFields = {
  name: fields.text(80),
  amount: fields.money,
  frequency: z.enum(['monthly', 'termly', 'one_time'], 'REQUIRED'),
  priority: z.coerce.number('REQUIRED').int('REQUIRED').min(1, 'REQUIRED').max(99, 'REQUIRED'),
  is_active: z.boolean(),
  // Empty: every class
  class_ids: z.array(fields.id).max(200),
};

const classNames = (classes) => classes.map(({ name }) => name).join(', ') || null;

async function findClasses(req, yearId, ids) {
  const wanted = [...new Set(ids)];
  if (!wanted.length) return [];
  const found = await scoped(Class, req.tenant.clientId).findAll({ where: { id: wanted, academic_year_id: yearId } });
  if (found.length !== wanted.length) throw notFound();
  return found;
}

async function limitTo(schoolId, itemId, classes, transaction) {
  await scoped(FeeItemClass, schoolId).destroy({ where: { fee_item_id: itemId }, transaction });
  for (const { id } of classes) {
    await scoped(FeeItemClass, schoolId).create({ fee_item_id: itemId, class_id: id }, { transaction });
  }
}

const CLASSES = { model: Class, as: 'classes', attributes: ['id', 'name'], through: { attributes: [] } };

items.get('/', verifyRoles(Roles.fee_structureViewRoles), async (req, res) => {
  const year = await yearOf(req);
  if (!year) return res.json([]);
  const [rows, lines] = await Promise.all([
    scoped(FeeItem, req.tenant.clientId).findAll({
      where: { academic_year_id: year.id },
      include: [CLASSES],
      order: [
        ['priority', 'ASC'],
        ['id', 'ASC'],
      ],
    }),
    countLines(req.tenant.clientId, 'fee_item_id'),
  ]);
  return res.json(rows.map((row) => ({ ...row.toJSON(), invoices: lines.get(row.id) ?? 0 })));
});

items.post('/', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const schema = z.object({
    ...itemFields,
    academic_year_id: fields.id,
    priority: itemFields.priority.default(1),
    is_active: itemFields.is_active.default(true),
    class_ids: itemFields.class_ids.default([]),
  });
  const { class_ids: classIds, ...input } = parse(schema, req.body);
  await findOwn(AcademicYear, req, input.academic_year_id);
  const classes = await findClasses(req, input.academic_year_id, classIds);
  const item = await db.transaction(async (transaction) => {
    const created = await scoped(FeeItem, req.tenant.clientId).create(input, { transaction });
    await limitTo(req.tenant.clientId, created.id, classes, transaction);
    const { name, amount, frequency } = input;
    const newValue = { name, amount, frequency, classes: classNames(classes) };
    await audit(
      req,
      { action: 'fee.item.create', entity: 'fee_item', entityId: created.id, newValue },
      { transaction }
    );
    return created;
  });
  return res.status(201).json({ id: item.id });
});

items.patch('/:id', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const { class_ids: classIds, ...input } = parse(z.object(itemFields).partial(), req.body);
  const item = await findOwn(FeeItem, req, req.params.id, { include: [CLASSES] });
  const classes = classIds && (await findClasses(req, item.academic_year_id, classIds));
  const before = { ...item.toJSON(), classes: classNames(item.classes) };
  const difference = changes(before, { ...input, classes: classes && classNames(classes) });
  if (!difference) return res.json({ message: 'Successfully Updated' });
  await db.transaction(async (transaction) => {
    await item.update(input, { transaction });
    if (classes) await limitTo(req.tenant.clientId, item.id, classes, transaction);
    await audit(
      req,
      { action: 'fee.item.change', entity: 'fee_item', entityId: item.id, ...difference },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

items.delete('/:id', verifyRoles(Roles.fee_structureSaveRoles), async (req, res) => {
  const item = await findOwn(FeeItem, req, req.params.id);
  await db.transaction(async (transaction) => {
    await limitTo(req.tenant.clientId, item.id, [], transaction);
    // Invoices and discounts hold it back
    await item.destroy({ transaction });
    const oldValue = { name: item.name, amount: item.amount };
    await audit(req, { action: 'fee.item.delete', entity: 'fee_item', entityId: item.id, oldValue }, { transaction });
  });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

//#region student discounts
const discounts = express.Router();

discounts.get('/', verifyRoles(Roles.fee_discountRoles), async (req, res) => {
  const { studentId } = parse(z.object({ studentId: fields.optionalId }), req.query);
  const rows = await scoped(StudentDiscount, req.tenant.clientId).findAll({
    where: studentId ? { student_id: studentId } : {},
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'student_code'] },
      { model: FeeItem, as: 'item', attributes: ['id', 'name'] },
      { model: BillingPeriod, as: 'start_period', attributes: ['id', 'name'] },
      { model: BillingPeriod, as: 'end_period', attributes: ['id', 'name'] },
      { model: User, as: 'approver', attributes: ['first_name', 'last_name'] },
    ],
    order: [
      ['is_active', 'DESC'],
      ['id', 'DESC'],
    ],
  });
  return res.json(rows.map((row) => ({ ...row.toJSON(), approver: nameOfUser(row.approver) })));
});

discounts.post('/', verifyRoles(Roles.fee_discountRoles), async (req, res) => {
  const input = parse(
    z.object({
      student_id: fields.id,
      fee_item_id: fields.optionalId,
      type: z.enum(['percent', 'fixed'], 'REQUIRED'),
      value: fields.money,
      reason: fields.reason,
      start_period_id: fields.id,
      end_period_id: fields.optionalId,
    }),
    req.body
  );
  if (input.type === 'percent' && Number(input.value) > 100) throw fail('INVALID_PERCENT');
  // Otherwise 200 off "everything" would come off every item, every month
  if (input.type === 'fixed' && !input.fee_item_id) throw fail('DISCOUNT_NEEDS_ITEM');
  const student = await findOwn(Student, req, input.student_id);
  if (student.status !== 'active') throw fail('STUDENT_NOT_ACTIVE');
  const item = input.fee_item_id ? await findOwn(FeeItem, req, input.fee_item_id) : null;
  const start = await findOwn(BillingPeriod, req, input.start_period_id);
  const end = input.end_period_id ? await findOwn(BillingPeriod, req, input.end_period_id) : null;
  if (end && end.end_date < start.start_date) throw fail('INVALID_DATES');

  const discount = await db.transaction(async (transaction) => {
    const values = { ...input, approved_by: req.user.id };
    const created = await scoped(StudentDiscount, req.tenant.clientId).create(values, { transaction });
    const newValue = {
      discount: input.type === 'percent' ? `${Number(input.value)}%` : input.value,
      fee_item: item?.name ?? null,
      start_period: start.name,
      end_period: end?.name ?? null,
      reason: input.reason,
    };
    await audit(
      req,
      { action: 'discount.create', entity: 'student', entityId: student.id, newValue },
      { transaction }
    );
    return created;
  });
  return res.status(201).json({ id: discount.id });
});

/** It stays on file, because earlier invoices used it. */
discounts.post('/:id/stop', verifyRoles(Roles.fee_discountRoles), async (req, res) => {
  const discount = await findOwn(StudentDiscount, req, req.params.id);
  if (discount.is_active) {
    await discount.update({ is_active: false });
    await audit(req, {
      action: 'discount.change',
      entity: 'student',
      entityId: discount.student_id,
      oldValue: { is_active: true },
      newValue: { is_active: false, reason: discount.reason },
    });
  }
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

module.exports = { periods, items, discounts };
