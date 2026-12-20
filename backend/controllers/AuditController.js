const express = require('express');
const { Op } = require('sequelize');
const AcademicYear = require('../models/AcademicYear');
const Announcement = require('../models/Announcement');
const AuditLog = require('../models/AuditLog');
const BillingPeriod = require('../models/BillingPeriod');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Client = require('../models/Client');
const FeeItem = require('../models/FeeItem');
const GradingTemplate = require('../models/GradingTemplate');
const Holiday = require('../models/Holiday');
const Parent = require('../models/Parent');
const Payment = require('../models/Payment');
const Role = require('../models/Role');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const Term = require('../models/Term');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { scoped } = require('../utils/tenantScope');
const { z, parse } = require('../utils/validate');

const route = express.Router();

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  // "user" also matches user.create, user.deactivate...
  action: z.string().regex(/^[a-z.]{1,60}$/).optional(),
  userId: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

const NAME_OF = {
  user: [User, ({ first_name, last_name }) => `${first_name} ${last_name}`.trim()],
  role: [Role, ({ role }) => role],
  school: [Client, ({ full_name }) => full_name],
  year: [AcademicYear, ({ name }) => name],
  term: [Term, ({ name }) => name],
  class: [Class, ({ name }) => name],
  subject: [Subject, ({ name }) => name],
  student: [Student, ({ full_name }) => full_name],
  parent: [Parent, ({ full_name }) => full_name],
  billing_period: [BillingPeriod, ({ name }) => name],
  fee_item: [FeeItem, ({ name }) => name],
  payment: [Payment, ({ receipt_no: receipt }) => receipt],
  announcement: [Announcement, ({ title }) => title],
  holiday: [Holiday, ({ name }) => name],
  grading_template: [GradingTemplate, ({ name }) => name],
  class_subject: [ClassSubject, ({ class: ofClass, subject }) => `${ofClass.name}, ${subject.name}`, ['class', 'subject']],
};

/** Adds `target`: the name of the user, class, student... the event is about. */
async function withTargets(rows) {
  const names = {};
  for (const [entity, [model, nameOf, include]] of Object.entries(NAME_OF)) {
    const ids = [...new Set(rows.filter((row) => row.entity === entity && row.entity_id).map((row) => row.entity_id))];
    const found = ids.length ? await model.findAll({ where: { id: ids }, include }) : [];
    names[entity] = new Map(found.map((item) => [item.id, nameOf(item)]));
  }
  return rows.map((row) => ({ ...row.toJSON(), target: names[row.entity]?.get(row.entity_id) ?? null }));
}

// Read only: there is deliberately no route that changes or deletes a record.
route.get('/', verifyRoles(Roles.audit_viewRoles), async (req, res) => {
  const { page, pageSize, action, userId, from, to } = parse(querySchema, req.query);
  const where = [];
  if (action) where.push({ action: { [Op.or]: [action, { [Op.startsWith]: `${action}.` }] } });
  if (userId) where.push({ user_id: userId });
  if (from) where.push({ createdAt: { [Op.gte]: new Date(`${from}T00:00:00`) } });
  if (to) where.push({ createdAt: { [Op.lte]: new Date(`${to}T23:59:59`) } });

  const { rows, count } = await scoped(AuditLog, req.tenant.clientId).findAndCountAll({
    where: { [Op.and]: where },
    include: [{ model: User, as: 'user', attributes: ['id', 'first_name', 'last_name', 'username'] }],
    order: [['id', 'DESC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  return res.json({ data: await withTargets(rows), meta: { page, pageSize, total: count } });
});

module.exports = route;
