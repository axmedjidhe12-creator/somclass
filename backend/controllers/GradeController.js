const express = require('express');
const db = require('../database');
const ClassSubject = require('../models/ClassSubject');
const Class = require('../models/Class');
const GradeEntry = require('../models/GradeEntry');
const GradeSubmission = require('../models/GradeSubmission');
const Term = require('../models/Term');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { idsOf, nameOfUser, requireActiveYear } = require('../utils/academicHelpers');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const {
  isScore,
  findSheet,
  submissionOf,
  refusalOf,
  templateOf,
  studentsOf,
  scaleOf,
  sheetsOf,
} = require('../utils/gradeHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const grades = express.Router();

/** The given term of this school, else the current one. */
async function findTerm(req, id) {
  const schoolId = req.tenant.clientId;
  if (!id) await requireActiveYear(schoolId);
  const terms = scoped(Term, schoolId);
  const term = id ? await terms.findByPk(id) : await terms.findOne({ where: { is_current: true } });
  if (!term) throw notFound();
  return term;
}

/** Every sheet of the term for the office; for a teacher the own subjects. */
grades.get('/status', verifyRoles(Roles.grade_listRoles), async (req, res) => {
  const { termId } = parse(z.object({ termId: fields.optionalId }), req.query);
  const term = await findTerm(req, termId);
  return res.json({ term: { id: term.id, name: term.name }, sheets: await sheetsOf(req, term) });
});

//#region one sheet
grades.get('/sheet', verifyRoles(Roles.grade_sheetRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { classSubjectId, termId } = parse(
    z.object({ classSubjectId: fields.id, termId: fields.optionalId }),
    req.query
  );
  const sheet = await findSheet(req, classSubjectId, termId);
  const submission = await submissionOf(schoolId, sheet);
  const status = submission?.status ?? 'missing';
  const [template, students] = await Promise.all([
    templateOf(schoolId, sheet.classSubject, submission),
    studentsOf(schoolId, sheet),
  ]);
  const { classSubject, term } = sheet;
  return res.json({
    class_subject_id: classSubject.id,
    class: { id: classSubject.class.id, name: classSubject.class.name },
    subject: classSubject.subject.name,
    teacher: nameOfUser(classSubject.teacher),
    term: { id: term.id, name: term.name },
    status,
    submitted_at: submission?.submitted_at ?? null,
    published_at: submission?.published_at ?? null,
    refused: refusalOf(req, { ...sheet, status }),
    components: template.components.map(({ id, name, max_mark }) => ({ id, name, max_mark: Number(max_mark) })),
    students,
    ...scaleOf(req.tenant.school),
  });
});

const sheetFields = { class_subject_id: fields.id, term_id: fields.id };
const saveSchema = z.object({
  ...sheetFields,
  scores: z
    .array(
      z.object({
        student_id: fields.id,
        component_id: fields.id,
        // Empty takes the score away: not entered, which is not zero
        score: z.preprocess(
          (value) => (value === '' ? null : value),
          z.union([z.null(), z.coerce.number('INVALID_SCORE')], 'INVALID_SCORE')
        ),
      }),
      'REQUIRED'
    )
    .min(1, 'REQUIRED')
    .max(5000),
});

/** Runs work(submission, transaction) while nobody else changes this sheet. */
const inSheetLock = (req, sheet, work) =>
  db.transaction(async (transaction) => {
    const lock = transaction.LOCK.UPDATE;
    await ClassSubject.findByPk(sheet.classSubject.id, { transaction, lock });
    return work(await submissionOf(req.tenant.clientId, sheet, { transaction, lock }), transaction);
  });

/**
 * Saves the scores that are sent and leaves the others alone. After submission
 * only the administration can do this, and each change is logged (FR-GRD-06).
 */
grades.put('/sheet', verifyRoles(Roles.grade_enterRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { class_subject_id: classSubjectId, term_id: termId, scores } = parse(saveSchema, req.body);
  const sheet = await findSheet(req, classSubjectId, termId);
  const about = { class_subject_id: classSubjectId, term_id: termId };

  const status = await inSheetLock(req, sheet, async (found, transaction) => {
    const refused = refusalOf(req, { ...sheet, status: found?.status ?? 'missing' });
    if (refused) throw fail(refused);

    let submission = found;
    if (!submission) {
      const { id } = await templateOf(schoolId, sheet.classSubject, null, transaction);
      submission = await scoped(GradeSubmission, schoolId).create({ ...about, template_id: id }, { transaction });
    }
    // Read after the row above exists, which keeps the template from changing
    const { components } = await templateOf(schoolId, sheet.classSubject, submission, transaction);
    const students = new Map((await studentsOf(schoolId, sheet, transaction)).map((row) => [row.id, row]));
    const partOf = (id) => components.find((part) => part.id === id);
    for (const { student_id, component_id, score } of scores) {
      if (!students.has(student_id)) throw fail('STUDENT_NOT_IN_CLASS');
      const part = partOf(component_id);
      if (!part) throw notFound();
      if (score !== null && !isScore(score, part.max_mark)) throw fail('INVALID_SCORE');
    }

    const before = ({ student_id, component_id }) => students.get(student_id).scores[component_id] ?? null;
    const changed = scores.filter((row) => before(row) !== row.score);
    const filled = changed.filter(({ score }) => score !== null);
    if (filled.length) {
      const rows = filled.map((row) => ({ ...row, ...about, record_client_id: schoolId, entered_by: req.user.id }));
      await GradeEntry.bulkCreate(rows, { updateOnDuplicate: ['score', 'entered_by', 'updatedAt'], transaction });
    }
    for (const { student_id, component_id, score } of changed) {
      if (score === null) await GradeEntry.destroy({ where: { ...about, student_id, component_id }, transaction });
    }

    if (changed.length && submission.status === 'submitted') {
      const list = (scoreOf) =>
        changed.map(
          (row) => `${students.get(row.student_id).full_name}, ${partOf(row.component_id).name}: ${scoreOf(row) ?? '–'}`
        );
      await audit(
        req,
        {
          action: submission.published_at ? 'grades.change_after_publish' : 'grades.change_after_submit',
          entity: 'class_subject',
          entityId: classSubjectId,
          oldValue: { scores: list(before) },
          newValue: { term: sheet.term.name, scores: list(({ score }) => score) },
        },
        { transaction }
      );
    }
    // Everything wiped again: as if it never began, so the template is free
    if (submission.status === 'draft' && !(await GradeEntry.count({ where: about, transaction }))) {
      await submission.destroy({ transaction });
      return 'missing';
    }
    return submission.status;
  });
  return res.json({ status });
});

/** Moves a sheet from one state to the next, with a line in the log. */
async function moveSheet(req, sheet, { from, otherwise, values, action, reason }) {
  await inSheetLock(req, sheet, async (submission, transaction) => {
    if (submission?.status !== from) throw fail(submission ? otherwise : 'GRADES_MISSING');
    await submission.update(values, { transaction });
    await audit(
      req,
      {
        action,
        entity: 'class_subject',
        entityId: sheet.classSubject.id,
        newValue: { term: sheet.term.name, reason },
      },
      { transaction }
    );
  });
}

const readSheet = async (req, extra) => {
  const input = parse(z.object({ ...sheetFields, ...extra }), req.body);
  return { ...input, sheet: await findSheet(req, input.class_subject_id, input.term_id) };
};

/** The teacher is done. Missing scores are allowed; the app warns about them. */
grades.post('/submit', verifyRoles(Roles.grade_submitRoles), async (req, res) => {
  const { sheet } = await readSheet(req);
  const refused = refusalOf(req, { ...sheet, status: 'draft' });
  if (refused) throw fail(refused);
  await moveSheet(req, sheet, {
    from: 'draft',
    otherwise: 'GRADES_LOCKED',
    values: { status: 'submitted', submitted_by: req.user.id, submitted_at: new Date() },
    action: 'grades.submit',
  });
  return res.json({ message: 'Successfully Updated' });
});

/** Back to the teacher, to correct something before it is published. */
grades.post('/return', verifyRoles(Roles.grade_publishRoles), async (req, res) => {
  const { sheet, reason } = await readSheet(req, { reason: fields.reason });
  await moveSheet(req, sheet, {
    from: 'submitted',
    otherwise: 'GRADES_NOT_SUBMITTED',
    values: { status: 'draft', submitted_by: null, submitted_at: null },
    action: 'grades.return',
    reason,
  });
  return res.json({ message: 'Successfully Updated' });
});

/** Hides a published sheet from families again, so it can be corrected. */
grades.post('/unlock', verifyRoles(Roles.grade_unlockRoles), async (req, res) => {
  const { sheet, reason } = await readSheet(req, { reason: fields.reason });
  await moveSheet(req, sheet, {
    from: 'published',
    otherwise: 'GRADES_NOT_PUBLISHED',
    values: { status: 'submitted' },
    action: 'grades.unlock',
    reason,
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

//#region publish
const publishTerm = express.Router();

/**
 * Publishes every submitted sheet of the term, or of one class or subject.
 * Safe to repeat: sheets submitted later are added.
 */
publishTerm.post('/:id/publish', verifyRoles(Roles.grade_publishRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = parse(z.object({ class_id: fields.optionalId, class_subject_id: fields.optionalId }), req.body);
  const term = await findTerm(req, req.params.id);
  const chosen = {
    ...(input.class_id && { class_id: input.class_id }),
    ...(input.class_subject_id && { id: input.class_subject_id }),
  };
  const published = await db.transaction(async (transaction) => {
    const sheets = await scoped(GradeSubmission, schoolId).findAll({
      where: { term_id: term.id, status: 'submitted' },
      include: [
        {
          model: ClassSubject,
          as: 'class_subject',
          where: chosen,
          include: [{ model: Class, as: 'class', attributes: ['id', 'name'] }],
        },
      ],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!sheets.length) throw fail('GRADES_NOT_SUBMITTED');
    const now = new Date();
    await GradeSubmission.update(
      { status: 'published', published_by: req.user.id, published_at: now },
      { where: { id: idsOf(sheets, 'id') }, transaction }
    );
    if (!term.published_at) await term.update({ published_at: now }, { transaction });
    const classes = [...new Set(sheets.map((sheet) => sheet.class_subject.class.name))];
    await audit(
      req,
      {
        action: 'grades.publish',
        entity: 'term',
        entityId: term.id,
        newValue: { subjects: sheets.length, classes },
      },
      { transaction }
    );
    return sheets.length;
  });
  return res.json({ published });
});
//#endregion

module.exports = { grades, publishTerm };
