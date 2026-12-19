const express = require('express');
const { Op } = require('sequelize');
const BillingPeriod = require('../models/BillingPeriod');
const Class = require('../models/Class');
const Client = require('../models/Client');
const Enrollment = require('../models/Enrollment');
const FeeItem = require('../models/FeeItem');
const InvoiceLine = require('../models/InvoiceLine');
const Payment = require('../models/Payment');
const PaymentAllocation = require('../models/PaymentAllocation');
const Student = require('../models/Student');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { today, activeYear, nameOfUser, viewerOf, visibleStudentWhere } = require('../utils/academicHelpers');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const {
  balancesOf,
  spendCredit,
  reverseAllocations,
  nextReceiptNumber,
  mainParents,
} = require('../utils/feeHelpers');
const { fromCents } = require('../utils/money');
const { inEnrollmentLock: inSchoolLock } = require('../utils/studentHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const route = express.Router();

const METHODS = ['cash', 'bank', 'mobile_money'];
const unlessBlank = (schema) => z.preprocess((value) => value || undefined, schema.optional());

const listSchema = z.object({
  // A receipt number, or a student's name or number
  q: z.string().trim().max(100).optional(),
  from: unlessBlank(fields.date),
  to: unlessBlank(fields.date),
  method: unlessBlank(z.enum(METHODS)),
  status: unlessBlank(z.enum(['valid', 'cancelled'])),
  studentId: fields.optionalId,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const CASHIER = { model: User, as: 'cashier', attributes: ['first_name', 'last_name'] };
/** Payments of other people's children do not exist, as far as a parent can tell. */
const visibleStudent = async (req) => ({
  model: Student,
  as: 'student',
  attributes: ['id', 'full_name', 'student_code'],
  required: true,
  where: await visibleStudentWhere(req),
});

route.get('/', verifyRoles(Roles.fee_paymentViewRoles), async (req, res) => {
  const { page, pageSize, q, from, to, method, status, studentId } = parse(listSchema, req.query);
  const where = [];
  if (from) where.push({ paid_on: { [Op.gte]: from } });
  if (to) where.push({ paid_on: { [Op.lte]: to } });
  if (method) where.push({ method });
  if (status) where.push({ status });
  if (studentId) where.push({ student_id: studentId });
  if (q) {
    const contains = { [Op.substring]: q };
    const keys = ['receipt_no', '$student.full_name$', '$student.student_code$'];
    where.push({ [Op.or]: keys.map((key) => ({ [key]: contains })) });
  }
  const { rows, count } = await scoped(Payment, req.tenant.clientId).findAndCountAll({
    where: { [Op.and]: where },
    attributes: ['id', 'receipt_no', 'amount', 'method', 'reference', 'paid_on', 'status'],
    include: [await visibleStudent(req), CASHIER],
    order: [['id', 'DESC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  return res.json({
    data: rows.map((row) => ({ ...row.toJSON(), cashier: nameOfUser(row.cashier) })),
    meta: { page, pageSize, total: count },
  });
});

//#region record
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The class printed on the receipt, also when the student moves on later. */
async function classIdOf(schoolId, studentId, transaction) {
  const year = await activeYear(schoolId, { transaction });
  if (!year) return null;
  const where = { student_id: studentId, academic_year_id: year.id, status: 'active' };
  const place = await scoped(Enrollment, schoolId).findOne({ where, transaction });
  return place?.class_id ?? null;
}

/**
 * The browser sends a new key for every payment form. When the answer gets
 * lost on a weak network, the retry finds the first payment by that key.
 */
route.post('/', verifyRoles(Roles.fee_payRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const key = req.get('idempotency-key')?.toLowerCase() ?? '';
  if (!UUID.test(key)) throw fail('IDEMPOTENCY_KEY_REQUIRED');
  const input = parse(
    z.object({
      student_id: fields.id,
      amount: fields.money,
      method: z.enum(METHODS, 'REQUIRED'),
      reference: fields.optionalText(60),
      paid_on: fields.optionalDate,
      note: fields.optionalText(255),
    }),
    req.body
  );
  const paidOn = input.paid_on ?? today();
  if (paidOn > today()) throw fail('INVALID_PAYMENT_DATE');

  const { payment, isNew } = await inSchoolLock(schoolId, async (transaction, school) => {
    const payments = scoped(Payment, schoolId);
    const earlier = await payments.findOne({ where: { idempotency_key: key }, transaction });
    if (earlier) {
      const same = earlier.student_id === input.student_id && earlier.amount === input.amount;
      if (!same) throw fail('IDEMPOTENCY_CONFLICT');
      return { payment: earlier, isNew: false };
    }
    const student = await scoped(Student, schoolId).findByPk(input.student_id, { transaction });
    if (!student) throw notFound();
    const created = await payments.create(
      {
        ...input,
        paid_on: paidOn,
        class_id: await classIdOf(schoolId, student.id, transaction),
        receipt_no: await nextReceiptNumber(school, transaction),
        unallocated: input.amount,
        received_by: req.user.id,
        idempotency_key: key,
      },
      { transaction }
    );
    await spendCredit(schoolId, [student.id], transaction);
    const balance = (await balancesOf(schoolId, [student.id], transaction)).get(student.id);
    await payments.update({ balance_after: fromCents(balance) }, { where: { id: created.id }, transaction });
    const newValue = { student: student.full_name, amount: input.amount, method: input.method, paid_on: paidOn };
    await audit(
      req,
      { action: 'payment.create', entity: 'payment', entityId: created.id, newValue },
      { transaction }
    );
    return { payment: created, isNew: true };
  });
  const { id, receipt_no, amount } = payment;
  return res.status(isNew ? 201 : 200).json({ id, receipt_no, amount });
});
//#endregion

//#region receipt, cancel
const PAID_FOR = {
  model: PaymentAllocation,
  as: 'allocations',
  include: [
    {
      model: InvoiceLine,
      as: 'line',
      include: [
        { model: FeeItem, as: 'item', attributes: ['name'] },
        { model: BillingPeriod, as: 'period', attributes: ['name'] },
      ],
    },
  ],
};

route.get('/:id/receipt', verifyRoles(Roles.fee_paymentViewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const payment = await scoped(Payment, schoolId).findByPk(req.params.id, {
    include: [await visibleStudent(req), { model: Class, as: 'class', attributes: ['id', 'name'] }, CASHIER, PAID_FOR],
    order: [[{ model: PaymentAllocation, as: 'allocations' }, 'id', 'ASC']],
  });
  if (!payment) throw notFound();
  const school = await Client.findByPk(schoolId, {
    attributes: ['full_name', 'motto', 'phone', 'email', 'address', 'currency'],
  });
  const office = viewerOf(req) === 'office';
  const parents = office ? await mainParents(schoolId, [payment.student_id]) : new Map();
  // On a cancelled receipt: what it had paid until then
  const counts = ({ reversed_at: reversed }) => reversed?.getTime() === payment.cancelled_at?.getTime();
  return res.json({
    school,
    id: payment.id,
    receipt_no: payment.receipt_no,
    status: payment.status,
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    paid_on: payment.paid_on,
    note: office ? payment.note : null,
    cashier: nameOfUser(payment.cashier),
    student: payment.student,
    class: payment.class,
    lines: payment.allocations.filter(counts).map(({ id, amount, line }) => ({
      id,
      amount,
      item: line.item.name,
      period: line.period.name,
    })),
    credit: payment.unallocated,
    balance_after: payment.balance_after,
    cancel_reason: payment.cancel_reason,
    cancelled_at: payment.cancelled_at,
    parent: parents.get(payment.student_id) ?? null,
  });
});

/** The row and its number stay; the invoices it paid are open again (BR-07). */
route.post('/:id/cancel', verifyRoles(Roles.fee_cancelRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { reason } = parse(z.object({ reason: fields.longReason }), req.body);
  await inSchoolLock(schoolId, async (transaction) => {
    const payment = await scoped(Payment, schoolId).findByPk(req.params.id, {
      include: [{ model: Student, as: 'student' }],
      transaction,
    });
    if (!payment) throw notFound();
    if (payment.status === 'cancelled') throw fail('PAYMENT_CANCELLED');
    // Whole seconds, as the database keeps them: the receipt compares the two
    const now = new Date(Math.floor(Date.now() / 1000) * 1000);
    await reverseAllocations(schoolId, { payment_id: payment.id }, now, transaction);
    await Payment.update(
      {
        status: 'cancelled',
        unallocated: '0.00',
        cancelled_by: req.user.id,
        cancelled_at: now,
        cancel_reason: reason,
      },
      { where: { id: payment.id }, transaction }
    );
    // Credit from another payment can now pay what is open again
    await spendCredit(schoolId, [payment.student_id], transaction);
    await audit(
      req,
      {
        action: 'payment.cancel',
        entity: 'payment',
        entityId: payment.id,
        oldValue: { student: payment.student.full_name, amount: payment.amount },
        newValue: { reason },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

module.exports = route;
