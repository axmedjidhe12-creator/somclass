const { Op } = require('sequelize');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Permission = require('../models/Permission');
const Role = require('../models/Role');
const Student = require('../models/Student');
const User = require('../models/User');
const { fail, notFound } = require('./errors');
const { scoped } = require('./tenantScope');

const pad = (value) => String(value).padStart(2, '0');

/** Today as YYYY-MM-DD on the server's clock. */
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const activeYear = (schoolId, options = {}) =>
  scoped(AcademicYear, schoolId).findOne({ ...options, where: { is_active: true } });

async function requireActiveYear(schoolId, options) {
  const year = await activeYear(schoolId, options);
  if (!year) throw fail('NO_ACTIVE_YEAR');
  return year;
}

const idsOf = (rows, key) => [...new Set(rows.map((row) => row[key]))];
const nameOfUser = (user) => (user ? `${user.first_name} ${user.last_name}`.trim() : null);

//#region who may see what (specification 5.3, "own")
const TEACHER_ROLES = ['teacher', 'class_teacher'];

/**
 * students.view means every student for the office, but only their own for
 * parents, students and teachers. Whoever manages students sees them all.
 */
function viewerOf(req) {
  const has = (permission) => req.user.permissions.includes(permission);
  if (has('students.manage')) return 'office';
  if (has('self.children.view')) return 'parent';
  if (has('self.records.view')) return 'student';
  return TEACHER_ROLES.includes(req.sessionUser.roles?.key) ? 'teacher' : 'office';
}

/** Classes of the active year where the caller is class teacher or teaches. */
async function ownClassIds(req) {
  const schoolId = req.tenant.clientId;
  const year = await activeYear(schoolId);
  if (!year) return [];
  const taught = await scoped(ClassSubject, schoolId).findAll({
    where: { teacher_id: req.user.id },
    attributes: ['class_id'],
  });
  const classes = await scoped(Class, schoolId).findAll({
    where: {
      academic_year_id: year.id,
      [Op.or]: [{ class_teacher_id: req.user.id }, { id: idsOf(taught, 'class_id') }],
    },
    attributes: ['id'],
  });
  return idsOf(classes, 'id');
}

/** Condition on Class for what the caller may see. */
async function visibleClassWhere(req) {
  if (req.user.permissions.includes('academics.classes.manage')) return {};
  const viewer = viewerOf(req);
  if (viewer === 'office') return {};
  return { id: viewer === 'teacher' ? await ownClassIds(req) : [] };
}

/** Condition on Student for what the caller may see. */
async function visibleStudentWhere(req) {
  const schoolId = req.tenant.clientId;
  const viewer = viewerOf(req);
  if (viewer === 'office') return {};
  if (viewer === 'student') return { user_id: req.user.id };
  if (viewer === 'parent') {
    const parents = await scoped(Parent, schoolId).findAll({ where: { user_id: req.user.id } });
    const links = await scoped(ParentStudent, schoolId).findAll({ where: { parent_id: idsOf(parents, 'id') } });
    return { id: idsOf(links, 'student_id') };
  }
  const places = await scoped(Enrollment, schoolId).findAll({
    where: { class_id: await ownClassIds(req), status: 'active' },
    attributes: ['student_id'],
  });
  return { id: idsOf(places, 'student_id') };
}

/** The class of a student in the active year, or null. */
async function classOfStudent(schoolId, studentId) {
  const place = await scoped(Enrollment, schoolId).findOne({
    where: { student_id: studentId, status: 'active' },
    include: [{ model: Class, as: 'class', attributes: ['id', 'name'] }],
  });
  return place?.class ?? null;
}

/** Classes whose announcements are for the caller: the own ones, or those of the children. */
async function concernedClassIds(req) {
  const viewer = viewerOf(req);
  if (viewer === 'office') return [];
  if (viewer === 'teacher') return ownClassIds(req);
  const schoolId = req.tenant.clientId;
  const students = await scoped(Student, schoolId).findAll({ where: await visibleStudentWhere(req), attributes: ['id'] });
  const places = await scoped(Enrollment, schoolId).findAll({
    where: { student_id: idsOf(students, 'id'), status: 'active' },
    attributes: ['class_id'],
  });
  return idsOf(places, 'class_id');
}

/** A student the caller may see. Others do not exist, as far as they can tell. */
async function findVisibleStudent(req, id, options = {}) {
  const student = await scoped(Student, req.tenant.clientId).findByPk(id, {
    ...options,
    where: await visibleStudentWhere(req),
  });
  if (!student) throw notFound();
  return student;
}
//#endregion

//#region teachers
/** Active users of the school who may enter grades: the ones who can teach. */
async function listTeachers(schoolId) {
  const canTeach = () => ({
    model: Permission,
    attributes: ['id'],
    through: { attributes: [] },
    where: { permission: 'grades.enter' },
    required: false,
  });
  const users = await scoped(User, schoolId).findAll({
    where: { active: true },
    attributes: ['id', 'first_name', 'last_name'],
    include: [canTeach(), { model: Role, as: 'roles', attributes: ['id', 'key'], include: [canTeach()] }],
    order: [
      ['first_name', 'ASC'],
      ['last_name', 'ASC'],
    ],
  });
  return users
    .filter((user) => user.Permissions.length || user.roles?.Permissions.length)
    // Administrators hold every permission, but do not stand in front of a class.
    .sort((a, b) => Number(b.roles?.key !== 'school_admin') - Number(a.roles?.key !== 'school_admin'))
    .map((user) => ({ id: user.id, name: nameOfUser(user) }));
}

async function assertTeacher(schoolId, userId) {
  if (!userId) return;
  if (!(await listTeachers(schoolId)).some(({ id }) => id === userId)) throw fail('INVALID_TEACHER');
}
//#endregion

module.exports = {
  today,
  activeYear,
  requireActiveYear,
  idsOf,
  nameOfUser,
  TEACHER_ROLES,
  viewerOf,
  classOfStudent,
  concernedClassIds,
  visibleClassWhere,
  visibleStudentWhere,
  findVisibleStudent,
  listTeachers,
  assertTeacher,
};
