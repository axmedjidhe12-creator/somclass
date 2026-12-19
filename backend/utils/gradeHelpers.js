const { Op } = require('sequelize');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const GradeEntry = require('../models/GradeEntry');
const GradeSubmission = require('../models/GradeSubmission');
const GradingComponent = require('../models/GradingComponent');
const GradingTemplate = require('../models/GradingTemplate');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const Term = require('../models/Term');
const User = require('../models/User');
const { idsOf, nameOfUser, viewerOf } = require('./academicHelpers');
const { notFound, forbidden } = require('./errors');
const { inEnrollmentLock: inSchoolLock } = require('./studentHelpers');
const { scoped } = require('./tenantScope');

//#region rules. Scores are whole halves, so adding them as numbers is exact
const isHalf = (value) => Number.isInteger(value * 2);

/** Components of 0.5 to 100 marks that make exactly 100 (BR-09). */
const makesHundred = (components) =>
  components.every(({ max_mark: max }) => max >= 0.5 && max <= 100 && isHalf(max)) &&
  components.reduce((sum, { max_mark: max }) => sum + max, 0) === 100;

const isScore = (score, max) => score >= 0 && score <= Number(max) && isHalf(score);

/** `scoreOf(componentId)` → { total, complete }. Nothing entered: total null. */
function totalOf(components, scoreOf) {
  const scores = components.map(({ id }) => scoreOf(id)).filter((score) => score !== undefined && score !== null);
  return {
    total: scores.length ? scores.reduce((sum, score) => sum + Number(score), 0) : null,
    complete: scores.length === components.length,
  };
}

/** Mean of the subjects with a complete grade, in hundredths (BR-12). */
function averageOf(subjects) {
  const totals = subjects.filter(({ complete }) => complete).map(({ total }) => total);
  return totals.length ? Math.round((totals.reduce((sum, total) => sum + total, 0) / totals.length) * 100) / 100 : null;
}
//#endregion

//#region templates
const FIRST_TEMPLATE = {
  name: 'Caadi',
  components: [
    ['Imtixaan 1', 20],
    ['Imtixaan 2', 20],
    ['Hawlqabad', 10],
    ['Imtixaanka dambe', 50],
  ],
};
const COMPONENTS = { model: GradingComponent, as: 'components', attributes: ['id', 'name', 'max_mark', 'sequence'] };
const IN_ORDER = [[{ model: GradingComponent, as: 'components' }, 'sequence', 'ASC']];

const findTemplate = (schoolId, where, transaction) =>
  scoped(GradingTemplate, schoolId).findOne({ where, include: [COMPONENTS], order: IN_ORDER, transaction });

const addComponents = (schoolId, templateId, components, transaction) =>
  GradingComponent.bulkCreate(
    components.map(({ name, max_mark }, index) => ({
      record_client_id: schoolId,
      template_id: templateId,
      name,
      max_mark,
      sequence: index + 1,
    })),
    { transaction }
  );

/** The school's default template. A new school gets the usual one on first use. */
async function defaultTemplate(schoolId) {
  const found = await findTemplate(schoolId, { is_default: true });
  if (found) return found;
  await inSchoolLock(schoolId, async (transaction) => {
    if (await scoped(GradingTemplate, schoolId).count({ where: { is_default: true }, transaction })) return;
    const { name, components } = FIRST_TEMPLATE;
    const created = await scoped(GradingTemplate, schoolId).create({ name, is_default: true }, { transaction });
    const rows = components.map(([label, max]) => ({ name: label, max_mark: max }));
    await addComponents(schoolId, created.id, rows, transaction);
  });
  return findTemplate(schoolId, { is_default: true });
}
//#endregion

//#region one sheet: a class-subject in a term
const teaches = (req, classSubject) => classSubject.teacher_id === req.user.id;

/**
 * The office sees every sheet, a teacher those assigned to them, and a class
 * teacher also the other subjects of the own class. Others are refused (403).
 */
function mayView(req, classSubject) {
  const viewer = viewerOf(req);
  if (viewer === 'office') return true;
  if (viewer !== 'teacher') return false;
  return (
    teaches(req, classSubject) ||
    (req.sessionUser.roles?.key === 'class_teacher' && classSubject.class.class_teacher_id === req.user.id)
  );
}

/** This term or an earlier one of the active year (BR-01). */
async function isOpenTerm(schoolId, year, term) {
  if (!year.is_active) return false;
  const current = await scoped(Term, schoolId).findOne({ where: { is_current: true } });
  return Boolean(current) && term.sequence <= current.sequence;
}

/** The error the caller would get on changing a score, or null (BR-11). */
function refusalOf(req, { classSubject, status, open }) {
  const has = (permission) => req.user.permissions.includes(permission);
  const office = viewerOf(req) === 'office';
  if (status === 'published') return 'GRADES_LOCKED';
  if (status === 'submitted') return office && has('grades.unlock') ? null : 'GRADES_LOCKED';
  if (!has('grades.enter') || !(office || teaches(req, classSubject))) return 'FORBIDDEN';
  return open ? null : 'TERM_NOT_OPEN';
}

/** The class-subject and term of a request, if the caller may see them. */
async function findSheet(req, classSubjectId, termId) {
  const schoolId = req.tenant.clientId;
  const classSubject = await scoped(ClassSubject, schoolId).findByPk(classSubjectId, {
    include: [
      { model: Class, as: 'class', include: [{ model: AcademicYear, as: 'year' }] },
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: User, as: 'teacher', attributes: ['id', 'first_name', 'last_name'] },
    ],
  });
  if (!classSubject) throw notFound();
  if (!mayView(req, classSubject)) throw forbidden();
  const { year } = classSubject.class;
  const where = { academic_year_id: year.id, ...(termId ? {} : { is_current: true }) };
  const term = termId
    ? await scoped(Term, schoolId).findByPk(termId, { where })
    : await scoped(Term, schoolId).findOne({ where });
  if (!term) throw notFound();
  return { classSubject, term, open: await isOpenTerm(schoolId, year, term) };
}

const submissionOf = (schoolId, { classSubject, term }, options = {}) =>
  scoped(GradeSubmission, schoolId).findOne({
    ...options,
    where: { class_subject_id: classSubject.id, term_id: term.id },
  });

/** The template a sheet uses: fixed once there are grades, else the chosen one. */
async function templateOf(schoolId, classSubject, submission, transaction) {
  const id = submission?.template_id ?? classSubject.grading_template_id;
  return id ? findTemplate(schoolId, { id }, transaction) : defaultTemplate(schoolId);
}

/** Students now in the class, then those who left it with grades this term. */
async function studentsOf(schoolId, { classSubject, term }, transaction) {
  const about = { class_subject_id: classSubject.id, term_id: term.id };
  const [places, entries] = await Promise.all([
    scoped(Enrollment, schoolId).findAll({
      where: { class_id: classSubject.class_id, status: 'active' },
      attributes: ['student_id'],
      transaction,
    }),
    scoped(GradeEntry, schoolId).findAll({ where: about, transaction }),
  ]);
  const current = new Set(idsOf(places, 'student_id'));
  const students = await scoped(Student, schoolId).findAll({
    where: { id: [...current, ...idsOf(entries, 'student_id')] },
    attributes: ['id', 'full_name', 'student_code'],
    order: [['full_name', 'ASC']],
    transaction,
  });
  const rows = students.map(({ id, full_name, student_code }) => {
    const scores = {};
    for (const entry of entries) if (entry.student_id === id) scores[entry.component_id] = Number(entry.score);
    return { id, full_name, student_code, left: !current.has(id), scores };
  });
  return rows.sort((a, b) => a.left - b.left);
}
//#endregion

/**
 * Grades of one student in one term: the given one, else the latest that has
 * grades. Parents, students and teachers only get published ones (FR-GRD-05).
 */
async function studentGrades(school, studentId, { termId, all }) {
  const schoolId = school.id;
  const entries = await scoped(GradeEntry, schoolId).findAll({ where: { student_id: studentId } });
  const submissions = entries.length
    ? await scoped(GradeSubmission, schoolId).findAll({
        where: {
          class_subject_id: idsOf(entries, 'class_subject_id'),
          term_id: idsOf(entries, 'term_id'),
          ...(all ? {} : { status: 'published' }),
        },
        include: [
          { model: Term, as: 'term' },
          {
            model: ClassSubject,
            as: 'class_subject',
            include: [
              { model: Subject, as: 'subject', attributes: ['id', 'name'] },
              { model: Class, as: 'class', attributes: ['id', 'name'] },
            ],
          },
        ],
      })
    : [];
  const scoresOf = (sheet) =>
    new Map(
      entries
        .filter((row) => row.class_subject_id === sheet.class_subject_id && row.term_id === sheet.term_id)
        .map((row) => [row.component_id, Number(row.score)])
    );
  // The ids above pair every subject with every term, so some have no scores
  const own = submissions.filter((sheet) => scoresOf(sheet).size);
  const terms = [...new Map(own.map(({ term }) => [term.id, term])).values()].sort((a, b) =>
    b.start_date.localeCompare(a.start_date)
  );
  const term = termId ? terms.find(({ id }) => id === termId) : terms[0];
  const sheets = own.filter((sheet) => sheet.term_id === term?.id);
  const [years, templates] = await Promise.all([
    AcademicYear.findAll({ where: { id: idsOf(terms, 'academic_year_id') } }),
    scoped(GradingTemplate, schoolId).findAll({
      where: { id: idsOf(sheets, 'template_id') },
      include: [COMPONENTS],
      order: IN_ORDER,
    }),
  ]);
  const yearName = (id) => years.find((year) => year.id === id)?.name;

  const subjects = sheets
    .map((sheet) => {
      const { components } = templates.find(({ id }) => id === sheet.template_id);
      const scores = scoresOf(sheet);
      return {
        id: sheet.class_subject_id,
        name: sheet.class_subject.subject.name,
        class: sheet.class_subject.class.name,
        status: sheet.status,
        components: components.map(({ id, name, max_mark }) => ({
          id,
          name,
          max_mark: Number(max_mark),
          score: scores.get(id) ?? null,
        })),
        ...totalOf(components, (id) => scores.get(id)),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    terms: terms.map(({ id, name, academic_year_id }) => ({ id, name, year: yearName(academic_year_id) })),
    term: term ? { id: term.id, name: term.name, year: yearName(term.academic_year_id) } : null,
    subjects,
    average: averageOf(subjects),
    ...scaleOf(school),
  };
}

/** How a school names its totals. Without bands the app uses the usual ones. */
const scaleOf = (school) => ({ pass_mark: school.pass_mark, bands: school.grade_bands });

/** Sheets, with their state, of the classes of a term (FR-GRD-08). */
async function sheetsOf(req, term) {
  const schoolId = req.tenant.clientId;
  const office = viewerOf(req) === 'office';
  const rows = await scoped(ClassSubject, schoolId).findAll({
    where: office ? {} : { teacher_id: req.user.id },
    include: [
      { model: Class, as: 'class', attributes: ['id', 'name', 'grade_level'], where: { academic_year_id: term.academic_year_id } },
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: User, as: 'teacher', attributes: ['id', 'first_name', 'last_name'] },
      { model: GradeSubmission, as: 'submissions', where: { term_id: term.id }, required: false },
    ],
    order: [
      [{ model: Class, as: 'class' }, 'grade_level', 'ASC'],
      [{ model: Class, as: 'class' }, 'name', 'ASC'],
      [{ model: Subject, as: 'subject' }, 'name', 'ASC'],
    ],
  });
  const classIds = idsOf(rows, 'class_id');
  const fallback = rows.length ? await defaultTemplate(schoolId) : null;
  const templateIds = rows.map((row) => row.submissions[0]?.template_id ?? row.grading_template_id ?? fallback.id);
  const [places, entries, components] = await Promise.all([
    scoped(Enrollment, schoolId).findAll({
      where: { class_id: classIds, status: 'active' },
      attributes: ['class_id', 'student_id'],
      raw: true,
    }),
    scoped(GradeEntry, schoolId).findAll({
      where: { term_id: term.id, class_subject_id: { [Op.in]: idsOf(rows, 'id') } },
      attributes: ['class_subject_id', 'student_id'],
      raw: true,
    }),
    scoped(GradingComponent, schoolId).findAll({ where: { template_id: [...new Set(templateIds)] }, raw: true }),
  ]);
  return rows.map((row, index) => {
    const students = new Set(places.filter(({ class_id }) => class_id === row.class_id).map(({ student_id }) => student_id));
    const submission = row.submissions[0];
    const parts = components.filter(({ template_id }) => template_id === templateIds[index]).length;
    return {
      class_subject_id: row.id,
      class: { id: row.class.id, name: row.class.name },
      subject: row.subject.name,
      teacher: nameOfUser(row.teacher),
      status: submission?.status ?? 'missing',
      submitted_at: submission?.submitted_at ?? null,
      published_at: submission?.published_at ?? null,
      students: students.size,
      // Scores entered, out of all that are needed
      entered: entries.filter((entry) => entry.class_subject_id === row.id && students.has(entry.student_id)).length,
      needed: students.size * parts,
    };
  });
}

module.exports = {
  makesHundred,
  isHalf,
  isScore,
  totalOf,
  averageOf,
  COMPONENTS,
  IN_ORDER,
  findTemplate,
  addComponents,
  defaultTemplate,
  findSheet,
  submissionOf,
  refusalOf,
  templateOf,
  studentsOf,
  studentGrades,
  scaleOf,
  sheetsOf,
};
