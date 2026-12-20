const { Op } = require('sequelize');
const BillingPeriod = require('../models/BillingPeriod');
const InvoiceLine = require('../models/InvoiceLine');
const MessageTemplate = require('../models/MessageTemplate');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { today, classOfStudent, findVisibleStudent, nameOfUser } = require('./academicHelpers');
const { countDays, studentDays } = require('./attendanceHelpers');
const { showDate } = require('./calendar');
const { fail, forbidden, notFound } = require('./errors');
const { mainParents } = require('./feeHelpers');
const { studentGrades } = require('./gradeHelpers');
const { MESSAGES, fill } = require('./messageTexts');
const { toCents, fromCents } = require('./money');
const { scoped } = require('./tenantScope');

/** The school's text of a message, else the usual one. */
async function textOf(schoolId, key, language) {
  const own = await scoped(MessageTemplate, schoolId).findOne({ where: { key, language } });
  return own?.body ?? MESSAGES[key][language];
}

/**
 * Whom a message is for: { name, phone, student }. With a student it is the
 * given parent, or else the main one. Without one: a parent or a user.
 */
async function recipientOf(req, { student_id, parent_id, user_id }) {
  const schoolId = req.tenant.clientId;
  const may = (permission) => req.user.permissions.includes(permission);
  if (student_id) {
    const student = await findVisibleStudent(req, student_id);
    if (!parent_id) {
      const parent = (await mainParents(schoolId, [student.id])).get(student.id);
      if (!parent) throw fail('NO_PHONE');
      return { ...parent, student };
    }
    const link = await scoped(ParentStudent, schoolId).findOne({
      where: { student_id: student.id, parent_id },
      include: [{ model: Parent, as: 'parent' }],
    });
    if (!link) throw notFound();
    return { name: link.parent.full_name, phone: link.parent.phone, student };
  }
  if (parent_id) {
    if (!may('parents.view')) throw forbidden();
    const parent = await scoped(Parent, schoolId).findByPk(parent_id);
    if (!parent) throw notFound();
    return { name: parent.full_name, phone: parent.phone, student: null };
  }
  if (!may('View Users')) throw forbidden();
  const user = await scoped(User, schoolId).findByPk(user_id);
  if (!user) throw notFound();
  if (!user.phone) throw fail('NO_PHONE');
  return { name: nameOfUser(user), phone: user.phone, student: null };
}

const moneyOf = (cents, currency) => {
  const value = Number(fromCents(Math.max(0, cents)));
  return `${value.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })} ${currency}`;
};

//#region facts, by message. Looked up here, so a message cannot claim anything else
const onDay = async ({ school, input }) => ({ date: showDate(input.date ?? today(), school.calendar) });

const FACTS = {
  general: async () => ({}),
  absent: onDay,
  late: onDay,
  async fee_reminder({ school, student }) {
    const lines = await scoped(InvoiceLine, school.id).findAll({
      where: { student_id: student.id, status: { [Op.in]: ['unpaid', 'partial'] } },
      include: [{ model: BillingPeriod, as: 'period', attributes: ['name', 'start_date'] }],
      order: [[{ model: BillingPeriod, as: 'period' }, 'start_date', 'ASC']],
    });
    if (!lines.length) throw fail('NOTHING_OWED');
    const owed = lines.reduce((sum, line) => sum + toCents(line.net) - toCents(line.paid), 0);
    const months = [...new Set(lines.map((line) => line.period.name))];
    return { amount: moneyOf(owed, school.currency), month: months.join(', ') };
  },
  async receipt({ school, student, input }) {
    const payment = await scoped(Payment, school.id).findByPk(input.payment_id, { where: { student_id: student.id } });
    if (!payment) throw notFound();
    if (payment.status !== 'valid') throw fail('PAYMENT_CANCELLED');
    return {
      amount: moneyOf(toCents(payment.amount), school.currency),
      date: showDate(payment.paid_on, school.calendar),
      receipt_no: payment.receipt_no,
      balance: moneyOf(toCents(payment.balance_after), school.currency),
    };
  },
  async often_absent({ school, student, input }) {
    const to = input.to ?? today();
    const days = await studentDays(school, student.id, input.from ?? to, to);
    return { count: countDays(days).absent };
  },
  async results({ school, student, input }) {
    const { term, average } = await studentGrades(school, student.id, { termId: input.term_id, all: false });
    if (!term || average === null) throw fail('GRADES_NOT_PUBLISHED');
    return { term: term.name, average };
  },
};
//#endregion

/** A message ready to open in WhatsApp: { name, phone, language, text }. */
async function prepareMessage(req, input) {
  const { school } = req.tenant;
  const { needs } = MESSAGES[input.template];
  if (needs && !needs.some((permission) => req.user.permissions.includes(permission))) throw forbidden();
  const { name, phone, student } = await recipientOf(req, input);
  if (!student && input.template !== 'general') throw fail('REQUIRED');
  const language = input.language ?? school.language;
  const body = await textOf(school.id, input.template, language);
  const facts = await FACTS[input.template]({ school, student, input });
  const text = fill(body, {
    ...facts,
    parent_name: name,
    school_name: school.full_name,
    student_name: student?.full_name,
    class_name: student && body.includes('{class_name}') ? (await classOfStudent(school.id, student.id))?.name : '',
  });
  return { name, phone, language, text };
}

module.exports = { recipientOf, prepareMessage };
