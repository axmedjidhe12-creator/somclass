// What each kind of user finds on the first page (specification 6.12).
const { Op } = require('sequelize');
const AttendanceRecord = require('../models/AttendanceRecord');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const GradeSubmission = require('../models/GradeSubmission');
const Role = require('../models/Role');
const Student = require('../models/Student');
const User = require('../models/User');
const { TEACHER_ROLES, classOfStudent, idsOf, today, visibleClassWhere, visibleStudentWhere } = require('./academicHelpers');
const { classRates, closedOn, countDays, daysOfStudents } = require('./attendanceHelpers');
const { balancesOf } = require('./feeHelpers');
const { studentGrades } = require('./gradeHelpers');
const { fromCents } = require('./money');
const { scoped } = require('./tenantScope');

const countTeachers = (schoolId) =>
  scoped(User, schoolId).count({
    where: { active: true },
    include: [{ model: Role, as: 'roles', where: { key: TEACHER_ROLES }, required: true }],
  });

/** Today: the share of students present, and which of the classes still wait. */
async function attendanceToday(req, year) {
  const { school, clientId: schoolId } = req.tenant;
  const date = today();
  const classes = await scoped(Class, schoolId).findAll({
    where: { ...(await visibleClassWhere(req)), academic_year_id: year.id },
    order: [
      ['grade_level', 'ASC'],
      ['name', 'ASC'],
    ],
  });
  const about = { class_id: idsOf(classes, 'id') };
  const [places, records, closed, { totals }] = await Promise.all([
    scoped(Enrollment, schoolId).findAll({ where: { ...about, status: 'active' }, attributes: ['class_id'], raw: true }),
    scoped(AttendanceRecord, schoolId).findAll({
      where: { ...about, date },
      attributes: ['class_id'],
      group: ['class_id'],
      raw: true,
    }),
    closedOn(school, date),
    classRates(school, { from: date, to: date, classIds: about.class_id }),
  ]);
  // An empty class has nobody to mark
  const filled = new Set(idsOf(places, 'class_id'));
  const taken = new Set(idsOf(records, 'class_id'));
  const due = classes.filter(({ id }) => filled.has(id));
  return {
    closed,
    rate: totals.rate,
    classes: due.length,
    waiting: due.filter(({ id }) => !taken.has(id)).map(({ id, name }) => ({ id, name })),
  };
}

/** Subjects whose grades the teacher has not handed in this term. */
async function gradesMissing(schoolId, term, teacherId) {
  const subjects = await scoped(ClassSubject, schoolId).findAll({
    where: teacherId ? { teacher_id: teacherId } : {},
    attributes: ['id'],
    include: [{ model: Class, as: 'class', attributes: [], where: { academic_year_id: term.academic_year_id } }],
  });
  const done = await scoped(GradeSubmission, schoolId).count({
    where: { class_subject_id: idsOf(subjects, 'id'), term_id: term.id, status: { [Op.ne]: 'draft' } },
  });
  return subjects.length - done;
}

/** For a parent every child, for a student the own record. */
async function familyCards(req, term) {
  const { school, clientId: schoolId } = req.tenant;
  const may = (permission) => req.user.permissions.includes(permission);
  const students = await scoped(Student, schoolId).findAll({
    where: await visibleStudentWhere(req),
    order: [['full_name', 'ASC']],
  });
  const ids = idsOf(students, 'id');
  const [balances, days] = await Promise.all([
    may('fees.invoices.view') ? balancesOf(schoolId, ids) : new Map(),
    term && may('attendance.view') ? daysOfStudents(school, ids, term.start_date, today()) : new Map(),
  ]);
  return Promise.all(
    students.map(async ({ id, full_name, status }) => {
      const grades = may('grades.view') ? await studentGrades(school, id, { all: false }) : null;
      return {
        id,
        full_name,
        status,
        class_name: (await classOfStudent(schoolId, id))?.name ?? null,
        // Of the latest term with published grades
        grades: grades?.term ? { term: grades.term.name, average: grades.average, pass_mark: grades.pass_mark } : null,
        // Of the current term
        attendance: countDays(days.get(id) ?? []),
        balance: balances.has(id) ? fromCents(balances.get(id)) : null,
      };
    })
  );
}

module.exports = { countTeachers, attendanceToday, gradesMissing, familyCards };
