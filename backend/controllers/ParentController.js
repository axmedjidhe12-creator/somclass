const express = require('express');
const { Op } = require('sequelize');
const db = require('../database');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Student = require('../models/Student');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { idsOf } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { issueLogin, isPhoneFree, splitName } = require('../utils/studentHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse, phoneInput } = require('../utils/validate');

const route = express.Router();

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const findParent = async (req) => {
  const parent = await scoped(Parent, req.tenant.clientId).findByPk(req.params.id);
  if (!parent) throw notFound();
  return parent;
};

/** Children of these parents, as { parent_id, relationship, student }. */
const childrenOf = (schoolId, parentIds) =>
  scoped(ParentStudent, schoolId).findAll({
    where: { parent_id: parentIds },
    include: [{ model: Student, as: 'student', attributes: ['id', 'student_code', 'full_name', 'status'] }],
    order: [[{ model: Student, as: 'student' }, 'full_name', 'ASC']],
  });

route.get('/', verifyRoles(Roles.parent_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { q, page, pageSize } = parse(listSchema, req.query);
  const conditions = [];
  if (q) {
    conditions.push({ full_name: { [Op.substring]: q } });
    // 0915 123 456 is stored as +251915123456
    const digits = q.replace(/[\s().-]/g, '').replace(/^(\+|0+)/, '');
    if (/^\d{3,}$/.test(digits)) conditions.push({ phone: { [Op.substring]: digits } });
  }
  const { rows, count } = await scoped(Parent, schoolId).findAndCountAll({
    where: conditions.length ? { [Op.or]: conditions } : {},
    order: [
      ['full_name', 'ASC'],
      ['id', 'ASC'],
    ],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  const links = await childrenOf(schoolId, idsOf(rows, 'id'));
  return res.json({
    data: rows.map(({ id, full_name, phone, user_id }) => ({
      id,
      full_name,
      phone,
      has_login: Boolean(user_id),
      children: links.filter((link) => link.parent_id === id).map(({ student }) => student),
    })),
    meta: { page, pageSize, total: count },
  });
});

route.get('/:id', verifyRoles(Roles.parent_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const parent = await findParent(req);
  const [links, login] = await Promise.all([
    childrenOf(schoolId, [parent.id]),
    parent.user_id
      ? scoped(User, schoolId).findByPk(parent.user_id, {
          attributes: ['id', 'username', 'phone', 'active', 'last_login_at'],
        })
      : null,
  ]);
  return res.json({
    id: parent.id,
    full_name: parent.full_name,
    phone: parent.phone,
    children: links.map(({ student, relationship, is_primary }) => ({ ...student.toJSON(), relationship, is_primary })),
    login,
  });
});

/** The login follows the phone, otherwise the parent could no longer sign in. */
route.patch('/:id', verifyRoles(Roles.parent_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = parse(z.object({ full_name: fields.text(150), phone: fields.phone }), req.body);
  const phone = phoneInput(input.phone, req.tenant.school.country_code);
  if (!phone) throw fail('INVALID_PHONE');
  const parent = await findParent(req);
  const difference = changes(parent, { ...input, phone });
  if (!difference) return res.json({ message: 'Successfully Updated' });
  const phoneFree = parent.user_id && (await isPhoneFree(schoolId, phone, parent.user_id));

  await db.transaction(async (transaction) => {
    await parent.update({ full_name: input.full_name, phone }, { transaction });
    if (parent.user_id) {
      await scoped(User, schoolId).update(
        { ...splitName(input.full_name), phone: phoneFree ? phone : null },
        { where: { id: parent.user_id }, transaction }
      );
    }
    await audit(req, { action: 'parent.update', entity: 'parent', entityId: parent.id, ...difference }, { transaction });
  });
  return res.json({ message: 'Successfully Updated' });
});

route.delete('/:id', verifyRoles(Roles.parent_saveRoles), async (req, res) => {
  const parent = await findParent(req);
  if (parent.user_id) throw fail('RECORD_IN_USE');
  if (await ParentStudent.count({ where: { parent_id: parent.id } })) throw fail('PARENT_HAS_CHILDREN');
  await parent.destroy();
  const oldValue = { full_name: parent.full_name, phone: parent.phone };
  await audit(req, { action: 'parent.delete', entity: 'parent', entityId: parent.id, oldValue });
  return res.json({ message: 'Successfully Deleted' });
});

route.post('/:id/login', verifyRoles(Roles.parent_saveRoles), async (req, res) =>
  res.json(await issueLogin(req, 'parent', await findParent(req)))
);

module.exports = route;
