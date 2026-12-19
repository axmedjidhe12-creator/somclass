const express = require('express');
const { fn, col } = require('sequelize');
const ClassSubject = require('../models/ClassSubject');
const Subject = require('../models/Subject');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { audit, changes } = require('../utils/audit');
const { notFound } = require('../utils/errors');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const schema = z.object({
  code: fields.text(20).toUpperCase(),
  name: fields.text(80),
  is_active: z.boolean().optional(),
});

const route = express.Router();

const findSubject = async (req) => {
  const subject = await scoped(Subject, req.tenant.clientId).findByPk(req.params.id);
  if (!subject) throw notFound();
  return subject;
};

route.get('/', verifyRoles(Roles.subject_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const [subjects, counts] = await Promise.all([
    scoped(Subject, schoolId).findAll({ order: [['name', 'ASC']] }),
    scoped(ClassSubject, schoolId).findAll({
      attributes: ['subject_id', [fn('COUNT', col('id')), 'classes']],
      group: ['subject_id'],
      raw: true,
    }),
  ]);
  const classes = new Map(counts.map((row) => [row.subject_id, Number(row.classes)]));
  return res.json(subjects.map((subject) => ({ ...subject.toJSON(), classes: classes.get(subject.id) ?? 0 })));
});

route.post('/', verifyRoles(Roles.subject_saveRoles), async (req, res) => {
  const subject = await scoped(Subject, req.tenant.clientId).create(parse(schema, req.body));
  await audit(req, {
    action: 'academic.subject.create',
    entity: 'subject',
    entityId: subject.id,
    newValue: { name: subject.name },
  });
  return res.status(201).json({ id: subject.id });
});

route.patch('/:id', verifyRoles(Roles.subject_saveRoles), async (req, res) => {
  const input = parse(schema.partial(), req.body);
  const subject = await findSubject(req);
  const difference = changes(subject, input);
  await subject.update(input);
  if (difference) {
    await audit(req, { action: 'academic.subject.update', entity: 'subject', entityId: subject.id, ...difference });
  }
  return res.json({ message: 'Successfully Updated' });
});

// A subject that classes use cannot be deleted, only switched off.
route.delete('/:id', verifyRoles(Roles.subject_saveRoles), async (req, res) => {
  const subject = await findSubject(req);
  await subject.destroy();
  await audit(req, {
    action: 'academic.subject.delete',
    entity: 'subject',
    entityId: subject.id,
    oldValue: { name: subject.name },
  });
  return res.json({ message: 'Successfully Deleted' });
});

module.exports = route;
