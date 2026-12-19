const express = require('express');
const { fn, col } = require('sequelize');
const db = require('../database');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const GradeSubmission = require('../models/GradeSubmission');
const GradingTemplate = require('../models/GradingTemplate');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const Term = require('../models/Term');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { activeYear, visibleClassWhere, listTeachers, nameOfUser, assertTeacher } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const editableFields = {
  // 0 is kindergarten
  grade_level: z.coerce.number('REQUIRED').int('REQUIRED').min(0, 'REQUIRED').max(12, 'REQUIRED'),
  section: fields.optionalText(10),
  name: fields.optionalText(40),
  capacity: fields.optionalNumber(1, 500),
  class_teacher_id: fields.optionalId,
};

/** Without a name of its own, grade 8 section A is "8A". */
const withName = (input) => ({
  ...input,
  section: input.section ?? '',
  name: input.name || `${input.grade_level || 'KG'}${input.section ?? ''}`,
});

const TEACHER_NAME = ['id', 'first_name', 'last_name'];

async function findClass(req, id, options = {}) {
  const found = await scoped(Class, req.tenant.clientId).findByPk(id, {
    ...options,
    where: await visibleClassWhere(req),
  });
  if (!found) throw notFound();
  return found;
}

async function countPerClass(Model, schoolId, where) {
  const rows = await scoped(Model, schoolId).findAll({
    where,
    attributes: ['class_id', [fn('COUNT', col('id')), 'total']],
    group: ['class_id'],
    raw: true,
  });
  const totals = new Map(rows.map((row) => [row.class_id, Number(row.total)]));
  return (id) => totals.get(id) ?? 0;
}

//#region classes
const classes = express.Router();

classes.get('/', verifyRoles(Roles.class_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { yearId } = parse(z.object({ yearId: fields.optionalId }), req.query);
  const wanted = yearId ?? (await activeYear(schoolId))?.id;
  if (!wanted) return res.json([]);

  const rows = await scoped(Class, schoolId).findAll({
    where: { ...(await visibleClassWhere(req)), academic_year_id: wanted },
    include: [{ model: User, as: 'class_teacher', attributes: TEACHER_NAME }],
    order: [
      ['grade_level', 'ASC'],
      ['name', 'ASC'],
    ],
  });
  const ids = rows.map(({ id }) => id);
  const [students, subjects] = await Promise.all([
    countPerClass(Enrollment, schoolId, { class_id: ids, status: 'active' }),
    countPerClass(ClassSubject, schoolId, { class_id: ids }),
  ]);
  return res.json(
    rows.map((row) => ({
      ...row.toJSON(),
      class_teacher: nameOfUser(row.class_teacher),
      students: students(row.id),
      subjects: subjects(row.id),
    }))
  );
});

classes.get('/teachers', verifyRoles(Roles.class_teachersRoles), async (req, res) =>
  res.json(await listTeachers(req.tenant.clientId))
);

classes.get('/:id', verifyRoles(Roles.class_viewRoles), async (req, res) => {
  const found = await findClass(req, req.params.id, {
    include: [
      { model: User, as: 'class_teacher', attributes: TEACHER_NAME },
      { model: AcademicYear, as: 'year', attributes: ['id', 'name', 'is_active'] },
    ],
  });
  const seesStudents = req.user.permissions.includes('students.view');
  const [subjects, places] = await Promise.all([
    ClassSubject.findAll({
      where: { class_id: found.id },
      include: [
        { model: Subject, as: 'subject', attributes: ['id', 'code', 'name'] },
        { model: User, as: 'teacher', attributes: TEACHER_NAME },
      ],
      order: [[{ model: Subject, as: 'subject' }, 'name', 'ASC']],
    }),
    seesStudents
      ? Enrollment.findAll({
          where: { class_id: found.id, status: 'active' },
          include: [{ model: Student, as: 'student', attributes: ['id', 'student_code', 'full_name', 'gender'] }],
          order: [[{ model: Student, as: 'student' }, 'full_name', 'ASC']],
        })
      : [],
  ]);
  return res.json({
    ...found.toJSON(),
    class_teacher: nameOfUser(found.class_teacher),
    class_subjects: subjects.map(({ id, subject, teacher_id, teacher, grading_template_id }) => ({
      id,
      subject,
      teacher_id,
      teacher: nameOfUser(teacher),
      grading_template_id,
    })),
    students: places.map(({ student }) => student),
  });
});

classes.post('/', verifyRoles(Roles.class_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = withName(parse(z.object({ ...editableFields, academic_year_id: fields.id }), req.body));
  if (!(await scoped(AcademicYear, schoolId).findByPk(input.academic_year_id))) throw notFound();
  await assertTeacher(schoolId, input.class_teacher_id);
  const created = await scoped(Class, schoolId).create(input);
  await audit(req, {
    action: 'academic.class.create',
    entity: 'class',
    entityId: created.id,
    newValue: { name: created.name },
  });
  return res.status(201).json({ id: created.id });
});

// A class stays in its year: its students, and later its grades, depend on it.
classes.patch('/:id', verifyRoles(Roles.class_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = withName(parse(z.object(editableFields), req.body));
  const found = await findClass(req, req.params.id, { include: [{ model: User, as: 'class_teacher', attributes: TEACHER_NAME }] });
  const { class_teacher_id: teacherId = null, ...plain } = input;
  if (teacherId !== found.class_teacher_id) await assertTeacher(schoolId, teacherId);
  const teacher = teacherId ? await scoped(User, schoolId).findByPk(teacherId) : null;
  // The log names the teacher instead of showing a number.
  const difference = changes(
    { ...found.toJSON(), class_teacher: nameOfUser(found.class_teacher) },
    { ...plain, class_teacher: nameOfUser(teacher) }
  );
  await found.update({ ...plain, class_teacher_id: teacherId });
  if (difference) {
    await audit(req, { action: 'academic.class.update', entity: 'class', entityId: found.id, ...difference });
  }
  return res.json({ message: 'Successfully Updated' });
});

// Students, also former ones, hold a class back.
classes.delete('/:id', verifyRoles(Roles.class_saveRoles), async (req, res) => {
  const found = await findClass(req, req.params.id);
  await db.transaction(async (transaction) => {
    await ClassSubject.destroy({ where: { class_id: found.id }, transaction });
    await found.destroy({ transaction });
    await audit(
      req,
      { action: 'academic.class.delete', entity: 'class', entityId: found.id, oldValue: { name: found.name } },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

//#region subjects of a class and their teachers
classes.post('/:id/subjects', verifyRoles(Roles.assignment_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const schema = z.object({ subject_ids: z.array(fields.id, 'REQUIRED').min(1, 'REQUIRED').max(100) });
  const wanted = [...new Set(parse(schema, req.body).subject_ids)];
  const found = await findClass(req, req.params.id);
  const subjects = await scoped(Subject, schoolId).findAll({ where: { id: wanted, is_active: true } });
  if (subjects.length !== wanted.length) throw notFound();

  const existing = await ClassSubject.findAll({ where: { class_id: found.id } });
  const added = subjects.filter(({ id }) => !existing.some((row) => row.subject_id === id));
  if (added.length) {
    await db.transaction(async (transaction) => {
      for (const { id } of added) {
        await scoped(ClassSubject, schoolId).create({ class_id: found.id, subject_id: id }, { transaction });
      }
      await audit(
        req,
        {
          action: 'academic.assignment.change',
          entity: 'class',
          entityId: found.id,
          newValue: { added_subjects: added.map(({ name }) => name) },
        },
        { transaction }
      );
    });
  }
  return res.status(201).json({ added: added.length });
});

const classSubjects = express.Router();

async function findClassSubject(req) {
  const row = await scoped(ClassSubject, req.tenant.clientId).findByPk(req.params.id, {
    include: [
      { model: Subject, as: 'subject' },
      { model: User, as: 'teacher', attributes: TEACHER_NAME },
    ],
  });
  if (!row) throw notFound();
  return row;
}

/** Another grading template, unless this term already has grades (BR-09). */
async function changeTemplate(req, row, templateId) {
  const schoolId = req.tenant.clientId;
  const find = (id) => (id ? scoped(GradingTemplate, schoolId).findByPk(id) : null);
  const [before, template, term] = await Promise.all([
    find(row.grading_template_id),
    find(templateId),
    scoped(Term, schoolId).findOne({ where: { is_current: true } }),
  ]);
  if (templateId && !template) throw notFound();
  if (term && (await GradeSubmission.count({ where: { class_subject_id: row.id, term_id: term.id } }))) {
    throw fail('TEMPLATE_LOCKED');
  }
  await row.update({ grading_template_id: templateId });
  await audit(req, {
    action: 'academic.assignment.change',
    entity: 'class',
    entityId: row.class_id,
    oldValue: { template: before?.name ?? null },
    newValue: { subject: row.subject.name, template: template?.name ?? null },
  });
}

classSubjects.patch('/:id', verifyRoles(Roles.assignment_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { teacher_id: teacherId, grading_template_id: templateId } = parse(
    z.object({ teacher_id: fields.optionalId, grading_template_id: fields.optionalId }),
    req.body
  );
  const row = await findClassSubject(req);
  if (templateId !== undefined && templateId !== row.grading_template_id) await changeTemplate(req, row, templateId);
  if (teacherId !== undefined && teacherId !== row.teacher_id) {
    await assertTeacher(schoolId, teacherId);
    const before = nameOfUser(row.teacher);
    await row.update({ teacher_id: teacherId });
    const teacher = teacherId ? nameOfUser(await scoped(User, schoolId).findByPk(teacherId)) : null;
    await audit(req, {
      action: 'academic.assignment.change',
      entity: 'class',
      entityId: row.class_id,
      oldValue: { teacher: before },
      newValue: { subject: row.subject.name, teacher },
    });
  }
  return res.json({ message: 'Successfully Updated' });
});

classSubjects.delete('/:id', verifyRoles(Roles.assignment_saveRoles), async (req, res) => {
  const row = await findClassSubject(req);
  await row.destroy();
  await audit(req, {
    action: 'academic.assignment.change',
    entity: 'class',
    entityId: row.class_id,
    oldValue: { removed_subjects: [row.subject.name] },
  });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

module.exports = { classes, classSubjects };
