const express = require('express');
const ClassSubject = require('../models/ClassSubject');
const GradeSubmission = require('../models/GradeSubmission');
const GradingComponent = require('../models/GradingComponent');
const GradingTemplate = require('../models/GradingTemplate');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const {
  makesHundred,
  COMPONENTS,
  IN_ORDER,
  findTemplate,
  addComponents,
  defaultTemplate,
  scaleOf,
} = require('../utils/gradeHelpers');
const { inEnrollmentLock: inSchoolLock } = require('../utils/studentHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const route = express.Router();

//#region templates
const templateSchema = z.object({
  name: fields.text(60),
  components: z
    .array(z.object({ name: fields.text(40), max_mark: z.coerce.number('TEMPLATE_NOT_100') }), 'REQUIRED')
    .min(1, 'TEMPLATE_NOT_100')
    .max(12)
    .refine(makesHundred, 'TEMPLATE_NOT_100'),
});

const describe = (components) => components.map(({ name, max_mark }) => `${name} ${Number(max_mark)}`);
const isUsed = (id, transaction) => GradeSubmission.count({ where: { template_id: id }, transaction });

async function findOwn(req, transaction) {
  const template = await findTemplate(req.tenant.clientId, { id: req.params.id }, transaction);
  if (!template) throw notFound();
  return template;
}

route.get('/templates', verifyRoles(Roles.grading_templateViewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  await defaultTemplate(schoolId);
  const count = { attributes: ['template_id'], group: ['template_id'] };
  const [templates, used, subjects] = await Promise.all([
    scoped(GradingTemplate, schoolId).findAll({
      include: [COMPONENTS],
      order: [['is_default', 'DESC'], ['name', 'ASC'], ...IN_ORDER],
    }),
    scoped(GradeSubmission, schoolId).findAll({ ...count, raw: true }),
    scoped(ClassSubject, schoolId).findAll({ attributes: ['grading_template_id'], raw: true }),
  ]);
  return res.json(
    templates.map(({ id, name, is_default, components }) => ({
      id,
      name,
      is_default,
      components: components.map((part) => ({ ...part.toJSON(), max_mark: Number(part.max_mark) })),
      // Only its name can still change
      used: used.some((row) => row.template_id === id),
      subjects: subjects.filter((row) => row.grading_template_id === id).length,
    }))
  );
});

route.post('/templates', verifyRoles(Roles.grading_templateSaveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { name, components } = parse(templateSchema, req.body);
  await defaultTemplate(schoolId);
  const created = await inSchoolLock(schoolId, async (transaction) => {
    const template = await scoped(GradingTemplate, schoolId).create({ name }, { transaction });
    await addComponents(schoolId, template.id, components, transaction);
    await audit(
      req,
      {
        action: 'grading.template.create',
        entity: 'grading_template',
        entityId: template.id,
        newValue: { name, components: describe(components) },
      },
      { transaction }
    );
    return template;
  });
  return res.status(201).json({ id: created.id });
});

route.patch('/templates/:id', verifyRoles(Roles.grading_templateSaveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { name, components } = parse(templateSchema, req.body);
  await inSchoolLock(schoolId, async (transaction) => {
    // Holds back a first grade, which refers to this row
    await GradingTemplate.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    const template = await findOwn(req, transaction);
    const [before, after] = [describe(template.components), describe(components)];
    const newParts = String(before) !== String(after);
    if (!newParts && template.name === name) return;
    if (newParts) {
      if (await isUsed(template.id, transaction)) throw fail('TEMPLATE_IN_USE');
      await GradingComponent.destroy({ where: { template_id: template.id }, transaction });
      await addComponents(schoolId, template.id, components, transaction);
    }
    const oldValue = { name: template.name, components: before };
    await template.update({ name }, { transaction });
    await audit(
      req,
      {
        action: 'grading.template.change',
        entity: 'grading_template',
        entityId: template.id,
        oldValue,
        newValue: { name, components: after },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

route.post('/templates/:id/default', verifyRoles(Roles.grading_templateSaveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  await inSchoolLock(schoolId, async (transaction) => {
    const template = await findOwn(req, transaction);
    if (template.is_default) return;
    const all = scoped(GradingTemplate, schoolId);
    await all.update({ is_default: false }, { where: { is_default: true }, transaction });
    await template.update({ is_default: true }, { transaction });
    await audit(
      req,
      { action: 'grading.template.default', entity: 'grading_template', entityId: template.id },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

route.delete('/templates/:id', verifyRoles(Roles.grading_templateSaveRoles), async (req, res) => {
  await inSchoolLock(req.tenant.clientId, async (transaction) => {
    const template = await findOwn(req, transaction);
    if (template.is_default) throw fail('TEMPLATE_IS_DEFAULT');
    if (await isUsed(template.id, transaction)) throw fail('TEMPLATE_IN_USE');
    await GradingComponent.destroy({ where: { template_id: template.id }, transaction });
    await template.destroy({ transaction });
    const oldValue = { name: template.name };
    await audit(
      req,
      { action: 'grading.template.delete', entity: 'grading_template', entityId: template.id, oldValue },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

//#region names of totals, e.g. 90 and up: Excellent
const bandsSchema = z.object({
  bands: z
    .array(
      z.object({ min: z.coerce.number('INVALID_BANDS').int('INVALID_BANDS').min(0, 'INVALID_BANDS').max(100, 'INVALID_BANDS'), label: fields.text(40) }),
      'INVALID_BANDS'
    )
    .max(12, 'INVALID_BANDS')
    .transform((bands) => bands.sort((a, b) => b.min - a.min))
    .refine(
      (bands) => bands.at(-1)?.min === 0 && bands.every(({ min }, index) => !index || min < bands[index - 1].min),
      'INVALID_BANDS'
    )
    // null: back to the usual ones
    .nullable(),
});

route.get('/bands', verifyRoles(Roles.grading_templateSaveRoles), (req, res) => res.json(scaleOf(req.tenant.school)));

route.put('/bands', verifyRoles(Roles.grading_templateSaveRoles), async (req, res) => {
  const { bands } = parse(bandsSchema, req.body);
  const { school } = req.tenant;
  const describeBands = (list) => list?.map(({ min, label }) => `${min}: ${label}`) ?? null;
  const [before, after] = [describeBands(school.grade_bands), describeBands(bands)];
  if (String(before) !== String(after)) {
    await school.update({ grade_bands: bands });
    await audit(req, {
      action: 'grading.bands.change',
      entity: 'school',
      entityId: school.id,
      oldValue: { bands: before },
      newValue: { bands: after },
    });
  }
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

module.exports = route;
