const { fn, col } = require('sequelize');
const Class = require('../models/Class');
const Enrollment = require('../models/Enrollment');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Student = require('../models/Student');
const { today } = require('./academicHelpers');
const { dateWithin, nextStudentCodes } = require('./studentHelpers');
const { readDate, readGender, readRelationship } = require('./studentSheet');
const { scoped } = require('./tenantScope');
const { normalizePhone } = require('./validate');

const CODE = /^[A-Z0-9][A-Z0-9._/-]{0,29}$/;
const className = (value) => value.toLowerCase().replace(/\s+/g, '');
const personKey = (name, birth) => `${name.toLowerCase().replace(/\s+/g, ' ')}|${birth}`;

/** What the checks compare against, read once for the whole file. */
async function readSchool(schoolId, year, transaction) {
  const [students, parents, classes, taken] = await Promise.all([
    scoped(Student, schoolId).findAll({
      attributes: ['student_code', 'full_name', 'date_of_birth'],
      raw: true,
      transaction,
    }),
    scoped(Parent, schoolId).findAll({ attributes: ['id', 'full_name', 'phone'], raw: true, transaction }),
    scoped(Class, schoolId).findAll({ where: { academic_year_id: year.id }, transaction }),
    scoped(Enrollment, schoolId).findAll({
      where: { academic_year_id: year.id, status: 'active' },
      attributes: ['class_id', [fn('COUNT', col('id')), 'total']],
      group: ['class_id'],
      raw: true,
      transaction,
    }),
  ]);
  return {
    codes: new Set(students.map((student) => student.student_code.toUpperCase())),
    people: new Set(
      students.filter((s) => s.date_of_birth).map((s) => personKey(s.full_name, s.date_of_birth))
    ),
    parents: new Map(parents.map((parent) => [parent.phone, parent])),
    classes: new Map(classes.map((item) => [className(item.name), item])),
    places: new Map(taken.map((row) => [row.class_id, Number(row.total)])),
  };
}

/**
 * Checks every row. `values` is what would be stored; `errors` stop the import,
 * `warnings` only ask for a second look.
 */
function checkRows(rows, school, countryCode) {
  const codesInFile = new Set();
  const phonesInFile = new Map();

  return rows.map((row) => {
    const errors = [];
    const warnings = [];
    const error = (field, code) => errors.push({ field, code });
    const text = (key) => (row[key] ?? '').trim();
    const read = (key, reader, code) => {
      if (!text(key)) return null;
      const value = reader(text(key));
      if (value === null) error(key, code);
      return value;
    };

    const values = {
      full_name: text('full_name').replace(/\s+/g, ' ').slice(0, 150),
      student_code: read('student_code', (v) => (CODE.test(v.toUpperCase()) ? v.toUpperCase() : null), 'INVALID_STUDENT_CODE'),
      gender: read('gender', readGender, 'INVALID_GENDER'),
      date_of_birth: read('date_of_birth', readDate, 'INVALID_DATE'),
      admission_date: read('admission_date', readDate, 'INVALID_DATE'),
      parent_name: text('parent_name').replace(/\s+/g, ' ').slice(0, 150) || null,
      parent_phone: read('parent_phone', (v) => normalizePhone(v, countryCode), 'INVALID_PHONE'),
      relationship: read('relationship', readRelationship, 'INVALID_RELATIONSHIP') ?? 'guardian',
      class_id: null,
    };

    if (!values.full_name) error('full_name', 'REQUIRED');
    if (!text('gender')) error('gender', 'REQUIRED');
    if (values.date_of_birth && (values.date_of_birth >= today() || values.date_of_birth < '1900-01-01')) {
      error('date_of_birth', 'INVALID_DATE_OF_BIRTH');
    }

    if (values.student_code) {
      if (school.codes.has(values.student_code)) error('student_code', 'STUDENT_CODE_TAKEN');
      else if (codesInFile.has(values.student_code)) error('student_code', 'CODE_TWICE_IN_FILE');
      codesInFile.add(values.student_code);
    }

    if (text('class')) {
      const target = school.classes.get(className(text('class')));
      if (!target) error('class', 'CLASS_NOT_FOUND');
      else {
        values.class_id = target.id;
        const places = (school.places.get(target.id) ?? 0) + 1;
        school.places.set(target.id, places);
        if (target.capacity !== null && places > target.capacity) error('class', 'CLASS_FULL');
      }
    }

    if (values.parent_name && !text('parent_phone')) error('parent_phone', 'REQUIRED');
    if (values.parent_phone) {
      const known = school.parents.get(values.parent_phone)?.full_name ?? phonesInFile.get(values.parent_phone);
      if (!values.parent_name && !known) error('parent_name', 'REQUIRED');
      if (known && values.parent_name && known.toLowerCase() !== values.parent_name.toLowerCase()) {
        warnings.push({ field: 'parent_name', code: 'PARENT_NAME_DIFFERS', known });
      }
      if (!known && values.parent_name) phonesInFile.set(values.parent_phone, values.parent_name);
    }

    if (values.full_name && values.date_of_birth) {
      const key = personKey(values.full_name, values.date_of_birth);
      if (school.people.has(key)) warnings.push({ field: 'full_name', code: 'POSSIBLE_DUPLICATE' });
      school.people.add(key);
    }
    return { line: row.line, raw: row, values, errors, warnings };
  });
}

async function checkStudentRows(req, year, rows, transaction) {
  const school = await readSchool(req.tenant.clientId, year, transaction);
  return checkRows(rows, school, req.tenant.school.country_code);
}

/** Stores checked rows in a few large statements. Call inside the lock. */
async function storeStudentRows(req, school, year, checked, transaction) {
  const mine = { record_client_id: school.id };
  const values = checked.map((row) => row.values);

  const given = values.map((row) => row.student_code).filter(Boolean);
  const codes = await nextStudentCodes(school, values.length - given.length, transaction, given);
  for (const row of values) row.student_code ??= codes.shift();

  await Student.bulkCreate(
    values.map(({ student_code, full_name, gender, date_of_birth, admission_date }) => ({
      ...mine,
      student_code,
      full_name,
      gender,
      date_of_birth,
      admission_date: admission_date ?? today(),
      added_by: req.user.id,
      updated_by: req.user.id,
    })),
    { transaction }
  );
  const created = await scoped(Student, school.id).findAll({
    where: { student_code: values.map((row) => row.student_code) },
    attributes: ['id', 'student_code'],
    transaction,
  });
  const studentIds = new Map(created.map((student) => [student.student_code, student.id]));

  const withParent = values.filter((row) => row.parent_phone);
  const phones = [...new Set(withParent.map((row) => row.parent_phone))];
  const findParents = async () =>
    new Map(
      (await scoped(Parent, school.id).findAll({ where: { phone: phones }, transaction })).map((p) => [p.phone, p.id])
    );
  const known = await findParents();
  const unknown = phones.filter((phone) => !known.has(phone));
  await Parent.bulkCreate(
    unknown.map((phone) => ({
      ...mine,
      phone,
      full_name: withParent.find((row) => row.parent_phone === phone && row.parent_name).parent_name,
    })),
    { transaction }
  );
  const parentIds = await findParents();
  await ParentStudent.bulkCreate(
    withParent.map((row) => ({
      ...mine,
      parent_id: parentIds.get(row.parent_phone),
      student_id: studentIds.get(row.student_code),
      relationship: row.relationship,
      is_primary: true,
    })),
    { transaction }
  );

  await Enrollment.bulkCreate(
    values
      .filter((row) => row.class_id)
      .map((row) => ({
        ...mine,
        student_id: studentIds.get(row.student_code),
        class_id: row.class_id,
        academic_year_id: year.id,
        start_date: dateWithin(year),
      })),
    { transaction }
  );
  return { students: values.length, parents: unknown.length };
}

module.exports = { checkStudentRows, storeStudentRows };
