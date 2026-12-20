// Report cards and class results. Only published grades count, so the school
// and the families always read the same numbers.
const { Op } = require('sequelize');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const GradeEntry = require('../models/GradeEntry');
const GradeSubmission = require('../models/GradeSubmission');
const GradingTemplate = require('../models/GradingTemplate');
const ReportComment = require('../models/ReportComment');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const { today, idsOf, nameOfUser } = require('./academicHelpers');
const { countDays, daysOfStudents } = require('./attendanceHelpers');
const { COMPONENTS, IN_ORDER, averageOf, scaleOf, totalOf } = require('./gradeHelpers');
const { letterhead } = require('./brandingHelpers');
const { scoped } = require('./tenantScope');

/** Standard competition ranking: 1, 2, 2, 4 (BR-12). No average: no rank. */
const ranksOf = (averages) =>
  averages.map((own) => (own === null ? null : 1 + averages.filter((other) => other !== null && other > own).length));

/**
 * The results of a class in a term: { ranked, subjects, cards }, by name.
 * `alsoId`: a student who has left the class since, and gets a card without a rank.
 */
async function classCards(school, found, term, alsoId = null) {
  const schoolId = school.id;
  const [places, classSubjects] = await Promise.all([
    scoped(Enrollment, schoolId).findAll({
      // Places of an earlier year end as promoted or retained; "left" is moved or gone
      where: { class_id: found.id, status: { [Op.ne]: 'left' } },
      attributes: ['student_id'],
    }),
    scoped(ClassSubject, schoolId).findAll({
      where: { class_id: found.id },
      include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }],
      order: [[{ model: Subject, as: 'subject' }, 'name', 'ASC']],
    }),
  ]);
  const members = new Set(idsOf(places, 'student_id'));
  const students = await scoped(Student, schoolId).findAll({
    where: { id: [...members, ...(alsoId ? [alsoId] : [])] },
    attributes: ['id', 'full_name', 'student_code'],
    order: [
      ['full_name', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  const ids = idsOf(students, 'id');
  const now = today();
  const [entries, sheets, comments, days] = await Promise.all([
    scoped(GradeEntry, schoolId).findAll({ where: { term_id: term.id, student_id: ids }, raw: true }),
    scoped(GradeSubmission, schoolId).findAll({
      where: { term_id: term.id, status: 'published' },
      include: [{ model: ClassSubject, as: 'class_subject', attributes: ['id', 'class_id', 'subject_id'] }],
    }),
    scoped(ReportComment, schoolId).findAll({ where: { term_id: term.id, student_id: ids } }),
    daysOfStudents(school, ids, term.start_date, term.end_date < now ? term.end_date : now),
  ]);
  const templates = await scoped(GradingTemplate, schoolId).findAll({
    where: { id: idsOf(sheets, 'template_id') },
    include: [COMPONENTS],
    order: IN_ORDER,
  });
  const partsOf = (sheet) => templates.find(({ id }) => id === sheet.template_id).components;

  // "student:class-subject" to component to score
  const scores = new Map();
  for (const { student_id, class_subject_id, component_id, score } of entries) {
    const key = `${student_id}:${class_subject_id}`;
    if (!scores.has(key)) scores.set(key, new Map());
    scores.get(key).set(component_id, Number(score));
  }
  const ownSheets = new Map(sheets.map((sheet) => [sheet.class_subject_id, sheet]));

  /** Grades got in this class, else those brought along from another one. */
  const resultOf = (studentId, { id, subject_id: subjectId, subject }) => {
    const own = ownSheets.get(id);
    const candidates = [own, ...sheets.filter((sheet) => sheet.class_subject.subject_id === subjectId)].filter(Boolean);
    const sheet = candidates.find((item) => scores.has(`${studentId}:${item.class_subject_id}`)) ?? own;
    const components = sheet ? partsOf(sheet) : [];
    const given = sheet && scores.get(`${studentId}:${sheet.class_subject_id}`);
    const { total, complete } = totalOf(components, (componentId) => given?.get(componentId));
    return {
      id,
      name: subject.name,
      components: components.map((part) => ({
        name: part.name,
        max_mark: Number(part.max_mark),
        score: given?.get(part.id) ?? null,
      })),
      total,
      complete: components.length > 0 && complete,
    };
  };

  const cards = students.map((student) => {
    const subjects = classSubjects.map((classSubject) => resultOf(student.id, classSubject));
    const comment = comments.find((row) => row.student_id === student.id);
    return {
      student: student.toJSON(),
      rank: null,
      subjects,
      average: averageOf(subjects),
      incomplete: subjects.some(({ complete }) => !complete),
      attendance: countDays(days.get(student.id) ?? []),
      class_teacher_comment: comment?.class_teacher_comment ?? null,
      director_comment: comment?.director_comment ?? null,
    };
  });
  const ranked = cards.filter(({ student }) => members.has(student.id));
  const ranks = ranksOf(ranked.map(({ average }) => average));
  ranked.forEach((card, index) => {
    card.rank = ranks[index];
  });
  return {
    ranked: ranks.filter((rank) => rank !== null).length,
    subjects: classSubjects.map(({ id, subject }) => ({ id, name: subject.name, published: ownSheets.has(id) })),
    cards,
  };
}

/** All that a page of report cards needs. A school can keep ranks to itself. */
async function reportCards(req, found, term, alsoId) {
  const { school } = req.tenant;
  const { ranked, subjects, cards } = await classCards(school, found, term, alsoId);
  return {
    school: await letterhead(school, req),
    class: { id: found.id, name: found.name, class_teacher: nameOfUser(found.class_teacher) },
    term: { id: term.id, name: term.name, year: found.year.name },
    ...scaleOf(school),
    subjects,
    ranked: school.show_rank ? ranked : null,
    cards: school.show_rank ? cards : cards.map((card) => ({ ...card, rank: null })),
  };
}

/** FR-RPT-05: how each subject went, and the students from best to last. */
async function classAnalysis(school, found, term) {
  const { subjects, cards } = await classCards(school, found, term);
  return {
    subjects: subjects.map((subject, index) => {
      const results = cards.map((card) => card.subjects[index]).filter(({ complete }) => complete);
      const totals = results.map(({ total }) => total);
      const passed = totals.filter((total) => total >= school.pass_mark).length;
      return {
        ...subject,
        students: totals.length,
        average: averageOf(results),
        highest: totals.length ? Math.max(...totals) : null,
        lowest: totals.length ? Math.min(...totals) : null,
        passed,
        pass_rate: totals.length ? Math.round((passed / totals.length) * 100) : null,
      };
    }),
    students: cards
      .filter(({ rank }) => rank !== null)
      .sort((a, b) => a.rank - b.rank)
      .map(({ student, average, rank, incomplete }) => ({ ...student, average, rank, incomplete })),
    total: cards.length,
  };
}

module.exports = { ranksOf, reportCards, classAnalysis };
