// Work on many students at once: the Excel import and the yearly promotion.
const express = require('express');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const Enrollment = require('../models/Enrollment');
const ImportJob = require('../models/ImportJob');
const Student = require('../models/Student');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { today, activeYear, requireActiveYear } = require('../utils/academicHelpers');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { discardTempFiles } = require('../utils/photoHelpers');
const { dateWithin, inEnrollmentLock, findOpenClass, enroll, closeEnrollment } = require('../utils/studentHelpers');
const { checkStudentRows, storeStudentRows } = require('../utils/studentImport');
const { buildStudentWorkbook, readStudentSheet } = require('../utils/studentSheet');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

//#region import: check the file, show it, then store all of it or nothing
const imports = express.Router();
imports.use(discardTempFiles);

imports.get('/students/template', verifyRoles(Roles.student_importRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { lang } = parse(z.object({ lang: z.enum(['so', 'en']).default('so') }), req.query);
  const year = await activeYear(schoolId);
  const classes = year
    ? await scoped(Class, schoolId).findAll({
        where: { academic_year_id: year.id },
        order: [
          ['grade_level', 'ASC'],
          ['name', 'ASC'],
        ],
      })
    : [];
  res.attachment('somclass-students.xlsx');
  return res.send(await buildStudentWorkbook([], lang, classes.map(({ name }) => name)));
});

imports.post('/students/validate', verifyRoles(Roles.student_importRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const year = await requireActiveYear(schoolId);
  const rows = await readStudentSheet(req.files?.file);
  const checked = await checkStudentRows(req, year, rows);
  const errorRows = checked.filter((row) => row.errors.length).length;

  // A new file replaces the one this user checked before; do not keep its names.
  const mine = { type: 'students', added_by: req.user.id, status: 'validated' };
  await scoped(ImportJob, schoolId).update({ status: 'failed', rows: null }, { where: mine });
  const job = await scoped(ImportJob, schoolId).create({
    ...mine,
    file_name: req.files.file.name.slice(0, 255),
    total_rows: checked.length,
    error_rows: errorRows,
    rows: JSON.stringify(rows),
  });
  return res.status(201).json({
    id: job.id,
    file_name: job.file_name,
    year: year.name,
    total_rows: job.total_rows,
    error_rows: errorRows,
    rows: checked.map(({ line, raw, errors, warnings }) => ({ ...raw, line, errors, warnings })),
  });
});

imports.post('/:id/commit', verifyRoles(Roles.student_importRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const result = await inEnrollmentLock(schoolId, async (transaction, school) => {
    const job = await scoped(ImportJob, schoolId).findByPk(req.params.id, { transaction });
    if (!job || job.added_by !== req.user.id) throw notFound();
    if (job.status === 'committed') throw fail('IMPORT_ALREADY_DONE');
    if (job.status !== 'validated') throw notFound();
    // Check again: the school may have changed since the file was checked.
    const year = await requireActiveYear(schoolId, { transaction });
    const checked = await checkStudentRows(req, year, JSON.parse(job.rows), transaction);
    if (checked.some((row) => row.errors.length)) throw fail('IMPORT_HAS_ERRORS');

    const stored = await storeStudentRows(req, school, year, checked, transaction);
    await job.update({ status: 'committed', rows: null }, { transaction });
    const newValue = { file: job.file_name, ...stored };
    await audit(req, { action: 'import.commit', entity: 'import', entityId: job.id, newValue }, { transaction });
    return stored;
  });
  return res.json(result);
});
//#endregion

//#region promotion: from a class of an earlier year into the active year
const promotions = express.Router();

const promotionSchema = z.object({
  from_class_id: fields.id,
  to_class_id: fields.optionalId,
  retain_class_id: fields.optionalId,
  // Students left out stay where they are, to be decided later.
  students: z
    .array(z.object({ id: fields.id, action: z.enum(['promote', 'retain', 'graduate']) }))
    .min(1, 'REQUIRED')
    .max(1000),
});

promotions.post('/', verifyRoles(Roles.student_promoteRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = parse(promotionSchema, req.body);
  const idsFor = (action) => input.students.filter((item) => item.action === action).map(({ id }) => id);
  const groups = { promote: idsFor('promote'), retain: idsFor('retain'), graduate: idsFor('graduate') };
  if (groups.promote.length && !input.to_class_id) throw fail('REQUIRED');
  if (groups.retain.length && !input.retain_class_id) throw fail('REQUIRED');

  const source = await scoped(Class, schoolId).findByPk(input.from_class_id, {
    include: [{ model: AcademicYear, as: 'year' }],
  });
  if (!source) throw notFound();
  const year = await requireActiveYear(schoolId);
  if (source.year.start_date >= year.start_date) throw fail('PROMOTION_SAME_YEAR');
  const endDate = today() < source.year.end_date ? today() : source.year.end_date;

  await inEnrollmentLock(schoolId, async (transaction) => {
    const ids = input.students.map(({ id }) => id);
    const where = { student_id: ids, status: 'active' };
    const [places, alreadyPlaced] = await Promise.all([
      Enrollment.findAll({
        where: { ...where, class_id: source.id },
        include: [{ model: Student, as: 'student', where: { status: 'active' } }],
        transaction,
      }),
      Enrollment.count({ where: { ...where, academic_year_id: year.id }, transaction }),
    ]);
    // Also refuses a student listed twice.
    if (places.length !== ids.length || alreadyPlaced) throw fail('PROMOTION_STUDENT_MOVED');
    const placeOf = new Map(places.map((place) => [place.student_id, place]));

    const move = async (students, classId, status) => {
      if (!students.length) return;
      const target = await findOpenClass(schoolId, classId, year, transaction, students.length);
      for (const id of students) {
        await closeEnrollment(placeOf.get(id), status, endDate, transaction);
        await enroll(schoolId, id, target, dateWithin(year), transaction);
      }
    };
    await move(groups.promote, input.to_class_id, 'promoted');
    await move(groups.retain, input.retain_class_id, 'retained');
    for (const id of groups.graduate) {
      const place = placeOf.get(id);
      await closeEnrollment(place, 'promoted', endDate, transaction);
      await place.student.update({ status: 'graduated', updated_by: req.user.id }, { transaction });
    }

    const newValue = {
      promoted: groups.promote.length,
      retained: groups.retain.length,
      graduated: groups.graduate.length,
    };
    await audit(req, { action: 'promotion.run', entity: 'class', entityId: source.id, newValue }, { transaction });
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

module.exports = { imports, promotions };
