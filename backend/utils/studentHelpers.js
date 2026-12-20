const { Op } = require('sequelize');
const db = require('../database');
const Class = require('../models/Class');
const Client = require('../models/Client');
const Enrollment = require('../models/Enrollment');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Role = require('../models/Role');
const Student = require('../models/Student');
const User = require('../models/User');
const { ROLE_IDS } = require('../seeds/roles');
const { today } = require('./academicHelpers');
const { audit } = require('./audit');
const { fail, notFound } = require('./errors');
const { hashPassword, temporaryPassword } = require('./passwordPolicy');
const { scoped } = require('./tenantScope');
const { resetPassword } = require('./userHelpers');
const { z, fields } = require('./validate');

const RELATIONSHIPS = ['father', 'mother', 'guardian', 'other'];

const studentFields = {
  student_code: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9._/-]{0,29}$/, 'INVALID_STUDENT_CODE')
      .optional()
  ),
  full_name: fields.text(150),
  gender: z.enum(['male', 'female'], 'REQUIRED'),
  date_of_birth: fields.optionalDate,
  admission_date: fields.date,
};

const assertDateOfBirth = (value) => {
  if (value && value >= today()) throw fail('INVALID_DATE_OF_BIRTH');
};

/** Today, or the nearest day that lies within the academic year. */
function dateWithin(year) {
  const now = today();
  if (now < year.start_date) return year.start_date;
  return now > year.end_date ? year.end_date : now;
}

/**
 * Runs one change to a school's students at a time. Student numbers and class
 * places are then counted correctly without locking each class.
 */
const inEnrollmentLock = (schoolId, work) =>
  db.transaction(async (transaction) => {
    const school = await Client.findByPk(schoolId, { transaction, lock: transaction.LOCK.UPDATE });
    return work(transaction, school);
  });

/** The next free student numbers, e.g. JIG-26-0001. Call inside the lock. */
async function nextStudentCodes(school, count, transaction, reserved = []) {
  const prefix = `${school.code}-${today().slice(2, 4)}-`;
  const taken = await scoped(Student, school.id).findAll({
    where: { student_code: { [Op.startsWith]: prefix } },
    attributes: ['student_code'],
    transaction,
  });
  const numbers = [...taken.map((row) => row.student_code), ...reserved]
    .filter((code) => code.startsWith(prefix))
    .map((code) => code.slice(prefix.length))
    .filter((rest) => /^\d{1,9}$/.test(rest))
    .map(Number);
  // Not Math.max(...numbers): a large school would exceed the argument limit.
  const last = numbers.reduce((highest, number) => Math.max(highest, number), 0);
  return Array.from({ length: count }, (_, index) => prefix + String(last + index + 1).padStart(4, '0'));
}

/** The class, if it is in the active year and has room. Call inside the lock. */
async function findOpenClass(schoolId, classId, year, transaction, places = 1) {
  const target = await scoped(Class, schoolId).findByPk(classId, { transaction });
  if (!target) throw notFound();
  if (target.academic_year_id !== year.id) throw fail('CLASS_NOT_IN_ACTIVE_YEAR');
  if (target.capacity !== null && places > 0) {
    const taken = await Enrollment.count({ where: { class_id: target.id, status: 'active' }, transaction });
    if (taken + places > target.capacity) throw fail('CLASS_FULL');
  }
  return target;
}

const enroll = (schoolId, studentId, target, startDate, transaction) =>
  scoped(Enrollment, schoolId).create(
    { student_id: studentId, class_id: target.id, academic_year_id: target.academic_year_id, start_date: startDate },
    { transaction }
  );

/** Closes an active place, never ending it before it began. */
const closeEnrollment = (enrollment, status, date, transaction) =>
  enrollment.update(
    { status, end_date: date < enrollment.start_date ? enrollment.start_date : date },
    { transaction }
  );

//#region parents
/** The parent with this phone, created when new (BR-15). */
async function findOrCreateParent(req, { full_name: fullName, phone }, transaction) {
  const schoolParents = scoped(Parent, req.tenant.clientId);
  const existing = await schoolParents.findOne({ where: { phone }, transaction });
  if (existing) return { parent: existing, existed: true };
  if (!fullName) throw fail('REQUIRED');
  const parent = await schoolParents.create({ full_name: fullName, phone }, { transaction });
  await audit(
    req,
    { action: 'parent.create', entity: 'parent', entityId: parent.id, newValue: { full_name: fullName, phone } },
    { transaction }
  );
  return { parent, existed: false };
}

/** Links a parent; the first one becomes the main contact. */
async function linkParent(req, student, parent, { relationship, isPrimary }, transaction) {
  const links = scoped(ParentStudent, req.tenant.clientId);
  const existing = await links.findAll({ where: { student_id: student.id }, transaction });
  if (existing.some((link) => link.parent_id === parent.id)) throw fail('ALREADY_LINKED');
  const primary = isPrimary || !existing.length;
  if (primary) await links.update({ is_primary: false }, { where: { student_id: student.id }, transaction });
  await links.create(
    { parent_id: parent.id, student_id: student.id, relationship, is_primary: primary },
    { transaction }
  );
  const newValue = { parent: parent.full_name, relationship };
  await audit(req, { action: 'student.parent.link', entity: 'student', entityId: student.id, newValue }, { transaction });
}
//#endregion

//#region logins of students and parents
/** A name in one field, as the first and last name of a user. */
function splitName(fullName) {
  const [first, ...rest] = fullName.trim().split(/\s+/);
  return { first_name: first.slice(0, 100), last_name: rest.join(' ').slice(0, 100) };
}

const usernameFor = (kind, person) => {
  if (kind === 'parent') return `p${person.phone.replace(/\D/g, '')}`;
  const code = person.student_code.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  return /^[a-z][a-z0-9._-]{2,}$/.test(code) ? code : `s-${code}`;
};

async function freeUsername(schoolId, wanted) {
  const taken = new Set(
    (
      await scoped(User, schoolId).findAll({
        where: { username: { [Op.startsWith]: wanted } },
        attributes: ['username'],
      })
    ).map(({ username }) => username)
  );
  let name = wanted;
  for (let number = 2; taken.has(name); number++) name = `${wanted}-${number}`;
  return name;
}

const isPhoneFree = async (schoolId, phone, exceptId = 0) =>
  !(await scoped(User, schoolId).count({ where: { phone, id: { [Op.ne]: exceptId } } }));

/**
 * Gives a student or parent a login, or a new temporary password when they have
 * one. Parents sign in with their phone; when that phone already belongs to
 * another user (a teacher with children here) they use the username.
 */
async function issueLogin(req, kind, person) {
  const schoolId = req.tenant.clientId;
  if (person.user_id) {
    const user = await scoped(User, schoolId).findByPk(person.user_id, { include: [{ model: Role, as: 'roles' }] });
    // Such a user may have been given a staff role since: not ours to reset.
    if (user.roles?.key !== kind) throw fail('FORBIDDEN');
    return { username: user.username, phone: user.phone, temporaryPassword: await resetPassword(req, user) };
  }

  const password = temporaryPassword();
  const values = {
    ...splitName(person.full_name),
    username: await freeUsername(schoolId, usernameFor(kind, person)),
    phone: kind === 'parent' && (await isPhoneFree(schoolId, person.phone)) ? person.phone : null,
    role_id: ROLE_IDS[kind],
    password: await hashPassword(password),
    must_change_password: true,
    language: req.tenant.school.language,
    added_by: req.user.id,
    updated_by: req.user.id,
  };
  if (kind === 'student') values.gender = person.gender === 'female' ? 'Female' : 'Male';

  const user = await db.transaction(async (transaction) => {
    // Two clicks at once must not make two logins.
    await person.reload({ transaction, lock: transaction.LOCK.UPDATE, include: [] });
    if (person.user_id) throw fail('HAS_LOGIN');
    const created = await scoped(User, schoolId).create(values, { transaction });
    await person.update({ user_id: created.id }, { transaction });
    const newValue = { username: created.username, role: kind };
    await audit(req, { action: 'user.create', entity: 'user', entityId: created.id, newValue }, { transaction });
    return created;
  });
  return { username: user.username, phone: user.phone, temporaryPassword: password };
}
//#endregion

module.exports = {
  RELATIONSHIPS,
  studentFields,
  assertDateOfBirth,
  dateWithin,
  inEnrollmentLock,
  nextStudentCodes,
  findOpenClass,
  enroll,
  closeEnrollment,
  findOrCreateParent,
  linkParent,
  splitName,
  isPhoneFree,
  issueLogin,
};
