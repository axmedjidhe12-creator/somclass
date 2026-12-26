const express = require('express');
const { Op, literal } = require('sequelize');
const Class = require('../models/Class');
const Client = require('../models/Client');
const Student = require('../models/Student');
const Term = require('../models/Term');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { activeYear, viewerOf } = require('../utils/academicHelpers');
const { attendanceToday, countTeachers, familyCards, gradesMissing } = require('../utils/dashboardHelpers');
const { feeOverview } = require('../utils/feeReports');
const { scoped } = require('../utils/tenantScope');

const route = express.Router();

const countWithoutClass = (schoolId, year) =>
  scoped(Student, schoolId).count({
    where: {
      status: 'active',
      id: {
        [Op.notIn]: literal(
          `(SELECT student_id FROM Enrollments WHERE status = 'active' AND academic_year_id = ${Number(year.id)})`
        ),
      },
    },
  });

/** Role-aware numbers for the main dashboard. */
route.get('/overview', verifyRoles(Roles.dashboard_viewRoles), async (req, res) => {
  if (req.tenant.platformAdmin) {
    const notPlatform = { [Op.ne]: Client.PLATFORM_ID };
    const [schools, activeSchools, activeUsers] = await Promise.all([
      Client.count({ where: { id: notPlatform } }),
      Client.count({ where: { id: notPlatform, status: 'active' } }),
      User.count({ where: { record_client_id: notPlatform, active: true } }),
    ]);
    return res.json({
      scope: 'platform',
      stats: { schools, active_schools: activeSchools, active_users: activeUsers },
    });
  }

  const schoolId = req.tenant.clientId;
  const may = (permission) => req.user.permissions.includes(permission);
  const year = await activeYear(schoolId);
  const term = year && (await scoped(Term, schoolId).findOne({ where: { is_current: true } }));
  const period = { year: year?.name ?? null, term: term?.name ?? null };

  // Head counts are for the office, not for teachers, parents or students.
  const viewer = viewerOf(req);
  if (viewer === 'parent' || viewer === 'student') {
    return res.json({ scope: 'user', stats: {}, students: await familyCards(req, term), ...period });
  }
  if (viewer === 'teacher') {
    const [attendance, missing] = await Promise.all([
      year && may('attendance.take') ? attendanceToday(req, year) : undefined,
      term && may('grades.enter') ? gradesMissing(schoolId, term, req.user.id) : undefined,
    ]);
    return res.json({ scope: 'user', stats: {}, attendance, grades_missing: missing, ...period });
  }

  const count = (permission, Model, where) => (may(permission) ? scoped(Model, schoolId).count({ where }) : undefined);
  const [students, withoutClass, teachers, classes, activeUsers, fees, attendance, missing] = await Promise.all([
    count('students.view', Student, { status: 'active' }),
    may('students.view') && year ? countWithoutClass(schoolId, year) : undefined,
    may('View Users') ? countTeachers(schoolId) : undefined,
    count('academics.classes.view', Class, { academic_year_id: year?.id ?? null }),
    count('View Users', User, { active: true }),
    may('fees.reports.view') ? feeOverview(schoolId, year) : undefined,
    year && may('attendance.view') ? attendanceToday(req, year) : undefined,
    term && may('grades.publish') ? gradesMissing(schoolId, term) : undefined,
  ]);
  return res.json({
    scope: 'school',
    stats: { students, without_class: withoutClass, teachers, classes, active_users: activeUsers },
    fees,
    attendance,
    grades_missing: missing,
    ...period,
  });
});

module.exports = route;
