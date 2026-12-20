const express = require('express');
const db = require('../database');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const Enrollment = require('../models/Enrollment');
const ReportComment = require('../models/ReportComment');
const Term = require('../models/Term');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { findVisibleStudent, viewerOf, visibleClassWhere } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { fail, forbidden, notFound } = require('../utils/errors');
const { studentGrades, scaleOf } = require('../utils/gradeHelpers');
const { reportCards, classAnalysis } = require('../utils/reportCards');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const cards = express.Router();
const comments = express.Router();
const academicReports = express.Router();

const WITH_PEOPLE = [
  { model: AcademicYear, as: 'year' },
  { model: User, as: 'class_teacher', attributes: ['id', 'first_name', 'last_name'] },
];

/** A class the caller may see and a term of its year. */
async function findClassAndTerm(req) {
  const schoolId = req.tenant.clientId;
  const { classId, termId } = parse(z.object({ classId: fields.id, termId: fields.id }), req.query);
  const found = await scoped(Class, schoolId).findByPk(classId, {
    where: await visibleClassWhere(req),
    include: WITH_PEOPLE,
  });
  const term =
    found && (await scoped(Term, schoolId).findByPk(termId, { where: { academic_year_id: found.academic_year_id } }));
  if (!term) throw notFound();
  return { found, term };
}

/** The class of a student in the year of a term: where they stayed, else the last. */
async function classDuring(schoolId, studentId, term) {
  const places = await scoped(Enrollment, schoolId).findAll({
    where: { student_id: studentId, academic_year_id: term.academic_year_id },
    include: [{ model: Class, as: 'class', include: WITH_PEOPLE }],
    order: [['id', 'DESC']],
  });
  return (places.find(({ status }) => status !== 'left') ?? places[0])?.class ?? null;
}

/** The comments the caller may write: a class teacher only the own one. */
function commentsFor(req, found) {
  if (!req.user.permissions.includes('reportcards.generate')) return [];
  if (viewerOf(req) === 'office') return ['class_teacher_comment', 'director_comment'];
  return found.class_teacher_id === req.user.id ? ['class_teacher_comment'] : [];
}

//#region cards
/** Families read the cards of their own children, not those of a class. */
cards.get('/', verifyRoles(Roles.reportcard_viewRoles), async (req, res) => {
  const { found, term } = await findClassAndTerm(req);
  return res.json({ ...(await reportCards(req, found, term)), may_comment: commentsFor(req, found) });
});

/** One student: the given term, or else the latest with published grades. */
cards.get('/:studentId', verifyRoles(Roles.reportcard_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { termId } = parse(z.object({ termId: fields.optionalId }), req.query);
  const student = await findVisibleStudent(req, req.params.studentId);
  const published = await studentGrades(req.tenant.school, student.id, { termId, all: false });
  if (!published.term) throw fail('NO_REPORT_CARD');
  const term = await scoped(Term, schoolId).findByPk(published.term.id);
  const found = await classDuring(schoolId, student.id, term);
  if (!found) throw fail('NO_REPORT_CARD');
  const all = await reportCards(req, found, term, student.id);
  return res.json({ ...all, cards: all.cards.filter((card) => card.student.id === student.id), may_comment: [] });
});
//#endregion

//#region comments
const comment = fields.optionalText(500);
const commentSchema = z.object({ class_teacher_comment: comment, director_comment: comment });

comments.put('/:studentId', verifyRoles(Roles.reportcard_commentRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { termId } = parse(z.object({ termId: fields.id }), req.query);
  const input = parse(commentSchema, req.body);
  const student = await findVisibleStudent(req, req.params.studentId);
  const term = await scoped(Term, schoolId).findByPk(termId);
  const found = term && (await classDuring(schoolId, student.id, term));
  if (!found) throw notFound();
  const allowed = commentsFor(req, found);
  if (Object.keys(input).some((field) => !allowed.includes(field))) throw forbidden();

  await db.transaction(async (transaction) => {
    // Two people writing at once must not make two rows
    await student.reload({ transaction, lock: transaction.LOCK.UPDATE });
    const where = { student_id: student.id, term_id: term.id };
    const row = await scoped(ReportComment, schoolId).findOne({ where, transaction });
    const difference = changes(row ?? {}, input);
    if (!difference) return;
    const values = { ...input, updated_by: req.user.id };
    if (row) await row.update(values, { transaction });
    else await scoped(ReportComment, schoolId).create({ ...where, ...values }, { transaction });
    await audit(
      req,
      { action: 'reportcard.comment', entity: 'student', entityId: student.id, ...difference },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

academicReports.get('/class-analysis', verifyRoles(Roles.report_academicRoles), async (req, res) => {
  const { found, term } = await findClassAndTerm(req);
  return res.json({
    class: { id: found.id, name: found.name },
    term: { id: term.id, name: term.name, year: found.year.name },
    ...scaleOf(req.tenant.school),
    ...(await classAnalysis(req.tenant.school, found, term)),
  });
});

module.exports = { cards, comments, academicReports };
