const express = require('express');
const { Op, literal } = require('sequelize');
const AcademicYear = require('../models/AcademicYear');
const BillingPeriod = require('../models/BillingPeriod');
const Class = require('../models/Class');
const Enrollment = require('../models/Enrollment');
const FeeItem = require('../models/FeeItem');
const InvoiceLine = require('../models/InvoiceLine');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Payment = require('../models/Payment');
const Student = require('../models/Student');
const User = require('../models/User');
const UserUpload = require('../models/UserUpload');
const { acceptFile } = require('../middlewares/acceptFile');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const {
  today,
  activeYear,
  requireActiveYear,
  idsOf,
  visibleStudentWhere,
  findVisibleStudent,
  viewerOf,
} = require('../utils/academicHelpers');
const { studentDays, countDays } = require('../utils/attendanceHelpers');
const { audit, changes } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { balancesOf, mainParents } = require('../utils/feeHelpers');
const { studentGrades } = require('../utils/gradeHelpers');
const { fromCents } = require('../utils/money');
const { readPhoto, replacePhoto } = require('../utils/photoHelpers');
const { resolveMediaUrl, deleteObject } = require('../utils/r2Storage');
const { buildStudentWorkbook } = require('../utils/studentSheet');
const {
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
  issueLogin,
} = require('../utils/studentHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse, phoneInput } = require('../utils/validate');

const route = express.Router();

const STATUSES = ['active', 'transferred', 'graduated', 'withdrawn'];

const filterFields = {
  q: z.string().trim().max(100).optional(),
  // A class id, or "none" for students without a class this year
  classId: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.union([z.literal('none'), z.coerce.number().int().positive()]).optional()
  ),
  status: z.preprocess((value) => (value === '' ? undefined : value), z.enum([...STATUSES, 'all']).default('active')),
};
const listSchema = z.object({
  ...filterFields,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const PHOTO = { model: UserUpload, as: 'photo', attributes: ['filepath'] };
const findManaged = async (req) => {
  const student = await scoped(Student, req.tenant.clientId).findByPk(req.params.id);
  if (!student) throw notFound();
  return student;
};

/** Students the caller may see that match the filters. */
async function studentWhere(req, year, { q, classId, status }) {
  const where = [await visibleStudentWhere(req)];
  if (status !== 'all') where.push({ status });
  if (q) {
    const contains = { [Op.substring]: q };
    where.push({ [Op.or]: [{ full_name: contains }, { student_code: contains }] });
  }
  // Both ids are whole numbers here, so they can be written into the SQL.
  const placed = (condition) => literal(`(SELECT student_id FROM Enrollments WHERE status = 'active' AND ${condition})`);
  if (classId === 'none') {
    if (year) where.push({ id: { [Op.notIn]: placed(`academic_year_id = ${Number(year.id)}`) } });
  } else if (classId) {
    where.push({ id: { [Op.in]: placed(`class_id = ${Number(classId)}`) } });
  }
  return { [Op.and]: where };
}

/** Student id to their class in the active year. */
async function currentClasses(schoolId, year, studentIds) {
  if (!year || !studentIds.length) return new Map();
  const places = await scoped(Enrollment, schoolId).findAll({
    where: { student_id: studentIds, academic_year_id: year.id, status: 'active' },
    include: [{ model: Class, as: 'class', attributes: ['id', 'name'] }],
  });
  return new Map(places.map((place) => [place.student_id, place.class]));
}

//#region read
route.get('/', verifyRoles(Roles.student_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { page, pageSize, ...filters } = parse(listSchema, req.query);
  const year = await activeYear(schoolId);
  const { rows, count } = await scoped(Student, schoolId).findAndCountAll({
    where: await studentWhere(req, year, filters),
    include: [PHOTO],
    order: [
      ['full_name', 'ASC'],
      ['id', 'ASC'],
    ],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  const classOf = await currentClasses(schoolId, year, idsOf(rows, 'id'));
  return res.json({
    data: rows.map((student) => ({
      id: student.id,
      student_code: student.student_code,
      full_name: student.full_name,
      gender: student.gender,
      status: student.status,
      img_url: resolveMediaUrl(student.photo?.filepath, req),
      class: classOf.get(student.id) ?? null,
    })),
    meta: { page, pageSize, total: count },
  });
});

route.get('/export', verifyRoles(Roles.student_exportRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { lang, ...filters } = parse(z.object({ ...filterFields, lang: z.enum(['so', 'en']).default('so') }), req.query);
  const year = await activeYear(schoolId);
  const students = await scoped(Student, schoolId).findAll({
    where: await studentWhere(req, year, filters),
    include: [{ model: ParentStudent, as: 'parent_links', include: [{ model: Parent, as: 'parent' }] }],
    order: [['full_name', 'ASC']],
  });
  const classOf = await currentClasses(schoolId, year, idsOf(students, 'id'));
  const rows = students.map((student) => {
    const link = student.parent_links.find((item) => item.is_primary) ?? student.parent_links[0];
    return {
      student_code: student.student_code,
      full_name: student.full_name,
      gender: student.gender,
      date_of_birth: student.date_of_birth,
      class: classOf.get(student.id)?.name,
      admission_date: student.admission_date,
      parent_name: link?.parent.full_name,
      parent_phone: link?.parent.phone,
      relationship: link?.relationship,
    };
  });
  await audit(req, { action: 'student.export', entity: 'student', newValue: { students: rows.length } });
  res.attachment(`students-${today()}.xlsx`);
  return res.send(await buildStudentWorkbook(rows, lang));
});

route.get('/:id', verifyRoles(Roles.student_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const student = await findVisibleStudent(req, req.params.id, { include: [PHOTO] });
  const may = (permission) => req.user.permissions.includes(permission);
  const [year, enrollments, links, login] = await Promise.all([
    activeYear(schoolId),
    scoped(Enrollment, schoolId).findAll({
      where: { student_id: student.id },
      include: [
        { model: Class, as: 'class', attributes: ['id', 'name'] },
        { model: AcademicYear, as: 'year', attributes: ['id', 'name'] },
      ],
      order: [['id', 'DESC']],
    }),
    may('parents.view')
      ? scoped(ParentStudent, schoolId).findAll({
          where: { student_id: student.id },
          include: [{ model: Parent, as: 'parent' }],
          order: [
            ['is_primary', 'DESC'],
            ['id', 'ASC'],
          ],
        })
      : null,
    may('students.manage') && student.user_id
      ? scoped(User, schoolId).findByPk(student.user_id, { attributes: ['id', 'username', 'active', 'last_login_at'] })
      : null,
  ]);
  const current = enrollments.find((row) => row.status === 'active' && row.academic_year_id === year?.id);
  return res.json({
    id: student.id,
    student_code: student.student_code,
    full_name: student.full_name,
    gender: student.gender,
    date_of_birth: student.date_of_birth,
    admission_date: student.admission_date,
    status: student.status,
    img_url: resolveMediaUrl(student.photo?.filepath, req),
    class: current?.class ?? null,
    enrollments: enrollments.map(({ id, status, start_date, end_date, class: place, year: ofYear }) => ({
      id,
      status,
      start_date,
      end_date,
      class: place,
      year: ofYear,
    })),
    // null: the caller may not see this
    parents:
      links?.map(({ parent, relationship, is_primary }) => ({
        id: parent.id,
        full_name: parent.full_name,
        phone: parent.phone,
        relationship,
        is_primary,
      })) ?? null,
    login,
  });
});

/** Everything billed to and paid by one student. */
route.get('/:id/statement', verifyRoles(Roles.fee_invoiceViewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const student = await findVisibleStudent(req, req.params.id);
  const about = { student_id: student.id };
  const office = viewerOf(req) === 'office';
  const year = await activeYear(schoolId);
  const [lines, payments, balances, parents, classOf] = await Promise.all([
    scoped(InvoiceLine, schoolId).findAll({
      where: about,
      attributes: ['id', 'gross', 'discount', 'net', 'paid', 'status', 'due_date', 'void_reason'],
      include: [
        { model: FeeItem, as: 'item', attributes: ['id', 'name'] },
        { model: BillingPeriod, as: 'period', attributes: ['id', 'name'] },
      ],
      // The order in which they are paid
      order: [
        [{ model: BillingPeriod, as: 'period' }, 'start_date', 'ASC'],
        [{ model: FeeItem, as: 'item' }, 'priority', 'ASC'],
        ['id', 'ASC'],
      ],
    }),
    scoped(Payment, schoolId).findAll({
      where: about,
      attributes: ['id', 'receipt_no', 'amount', 'method', 'reference', 'paid_on', 'status', 'cancel_reason'],
      order: [['id', 'DESC']],
    }),
    balancesOf(schoolId, [student.id]),
    office ? mainParents(schoolId, [student.id]) : new Map(),
    currentClasses(schoolId, year, [student.id]),
  ]);
  return res.json({
    student: { id: student.id, full_name: student.full_name, student_code: student.student_code, status: student.status },
    class: classOf.get(student.id) ?? null,
    parent: parents.get(student.id) ?? null,
    // Below zero: paid in advance
    balance: fromCents(balances.get(student.id)),
    lines,
    payments,
  });
});

const brief = ({ id, full_name, student_code }) => ({ id, full_name, student_code });

/** The days of one month, and the counts of that month and of the year. */
route.get('/:id/attendance', verifyRoles(Roles.attendance_ownRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { month = today().slice(0, 7) } = parse(
    z.object({ month: z.preprocess((value) => value || undefined, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional()) }),
    req.query
  );
  const student = await findVisibleStudent(req, req.params.id);
  const year = await activeYear(schoolId);
  const [start, end] = [`${month}-01`, `${month}-31`];
  const from = year && year.start_date < start ? year.start_date : start;
  const days = await studentDays(req.tenant.school, student.id, from, year && year.end_date > end ? year.end_date : end);
  const ofMonth = days.filter(({ date }) => date.startsWith(month));
  return res.json({
    student: brief(student),
    month,
    weekend_days: req.tenant.school.weekend_days,
    days: ofMonth,
    month_totals: countDays(ofMonth),
    year_totals: year ? countDays(days.filter(({ date }) => date >= year.start_date && date <= year.end_date)) : null,
  });
});

/** Published grades; the office also sees the ones still in progress. */
route.get('/:id/grades', verifyRoles(Roles.grade_ownRoles), async (req, res) => {
  const { termId } = parse(z.object({ termId: fields.optionalId }), req.query);
  const student = await findVisibleStudent(req, req.params.id);
  const grades = await studentGrades(req.tenant.school, student.id, { termId, all: viewerOf(req) === 'office' });
  return res.json({ student: brief(student), ...grades });
});
//#endregion

//#region create, change, remove
const createSchema = z.object({
  ...studentFields,
  admission_date: fields.optionalDate,
  class_id: fields.optionalId,
  parent_name: fields.optionalText(150),
  parent_phone: fields.phone,
  relationship: z.preprocess((value) => value || undefined, z.enum(RELATIONSHIPS).default('guardian')),
});

route.post('/', verifyRoles(Roles.student_saveRoles), acceptFile, async (req, res) => {
  const schoolId = req.tenant.clientId;
  const {
    class_id: classId,
    parent_name: parentName,
    parent_phone: rawPhone,
    relationship,
    ...input
  } = parse(createSchema, req.body);
  assertDateOfBirth(input.date_of_birth);
  const phone = phoneInput(rawPhone, req.tenant.school.country_code);
  if (parentName && !phone) throw fail('INVALID_PHONE');
  const year = classId ? await requireActiveYear(schoolId) : null;
  const photo = await readPhoto(req);

  const student = await inEnrollmentLock(schoolId, async (transaction, school) => {
    const target = year && (await findOpenClass(schoolId, classId, year, transaction));
    const created = await scoped(Student, schoolId).create(
      {
        ...input,
        student_code: input.student_code ?? (await nextStudentCodes(school, 1, transaction))[0],
        admission_date: input.admission_date ?? today(),
        added_by: req.user.id,
        updated_by: req.user.id,
      },
      { transaction }
    );
    if (target) await enroll(schoolId, created.id, target, dateWithin(year), transaction);
    const newValue = { student_code: created.student_code, full_name: created.full_name, class: target?.name };
    await audit(req, { action: 'student.create', entity: 'student', entityId: created.id, newValue }, { transaction });
    if (phone) {
      const { parent } = await findOrCreateParent(req, { full_name: parentName, phone }, transaction);
      await linkParent(req, created, parent, { relationship }, transaction);
    }
    return created;
  });
  if (photo) await replacePhoto(student, photo);
  return res.status(201).json({ id: student.id, student_code: student.student_code });
});

route.patch('/:id', verifyRoles(Roles.student_saveRoles), acceptFile, async (req, res) => {
  const input = parse(z.object(studentFields).partial(), req.body);
  assertDateOfBirth(input.date_of_birth);
  const student = await findManaged(req);
  const photo = await readPhoto(req);

  const difference = changes(student, input);
  await student.update({ ...input, updated_by: req.user.id });
  if (difference?.newValue.full_name && student.user_id) {
    await scoped(User, req.tenant.clientId).update(splitName(student.full_name), { where: { id: student.user_id } });
  }
  if (photo) await replacePhoto(student, photo);
  if (difference) {
    await audit(req, { action: 'student.update', entity: 'student', entityId: student.id, ...difference });
  }
  return res.json({ message: 'Successfully Updated' });
});

/** Only for a student entered by mistake; anyone with a history gets a status. */
route.delete('/:id', verifyRoles(Roles.student_saveRoles), async (req, res) => {
  const student = await findManaged(req);
  const upload = student.upload_id && (await UserUpload.findByPk(student.upload_id));
  await inEnrollmentLock(req.tenant.clientId, async (transaction) => {
    const about = { where: { student_id: student.id }, transaction };
    if (student.user_id || (await Enrollment.count(about)) > 1) throw fail('RECORD_IN_USE');
    await Enrollment.destroy(about);
    await ParentStudent.destroy(about);
    await student.destroy({ transaction });
    const oldValue = { student_code: student.student_code, full_name: student.full_name };
    await audit(req, { action: 'student.delete', entity: 'student', entityId: student.id, oldValue }, { transaction });
  });
  if (upload) {
    await deleteObject(upload.filepath);
    await upload.destroy();
  }
  return res.json({ message: 'Successfully Deleted' });
});

route.post('/:id/status', verifyRoles(Roles.student_saveRoles), async (req, res) => {
  const schema = z.object({ status: z.enum(STATUSES, 'REQUIRED'), reason: fields.optionalText(255) });
  const { status, reason } = parse(schema, req.body);
  const { id } = await findManaged(req);
  await inEnrollmentLock(req.tenant.clientId, async (transaction) => {
    const student = await Student.findByPk(id, { transaction });
    if (student.status === status) return;
    const before = student.status;
    await student.update({ status, updated_by: req.user.id }, { transaction });
    if (status !== 'active') {
      const open = await Enrollment.findAll({ where: { student_id: id, status: 'active' }, transaction });
      const closed = status === 'graduated' ? 'promoted' : 'left';
      for (const enrollment of open) await closeEnrollment(enrollment, closed, today(), transaction);
    }
    await audit(
      req,
      {
        action: 'student.status.change',
        entity: 'student',
        entityId: id,
        oldValue: { status: before },
        newValue: { status, reason },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

/** Moves a student to another class of the active year, or into a first one. */
route.post('/:id/transfer-class', verifyRoles(Roles.student_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { class_id: classId } = parse(z.object({ class_id: fields.id }), req.body);
  const { id } = await findManaged(req);
  const year = await requireActiveYear(schoolId);
  await inEnrollmentLock(schoolId, async (transaction) => {
    const student = await Student.findByPk(id, { transaction });
    if (student.status !== 'active') throw fail('STUDENT_NOT_ACTIVE');
    const current = await Enrollment.findOne({
      where: { student_id: id, academic_year_id: year.id, status: 'active' },
      include: [{ model: Class, as: 'class' }],
      transaction,
    });
    if (current?.class_id === classId) throw fail('SAME_CLASS');
    const target = await findOpenClass(schoolId, classId, year, transaction);
    const date = dateWithin(year);
    if (current) await closeEnrollment(current, 'left', date, transaction);
    await enroll(schoolId, id, target, date, transaction);
    await audit(
      req,
      {
        action: 'student.class.change',
        entity: 'student',
        entityId: id,
        oldValue: { class: current?.class.name ?? null },
        newValue: { class: target.name },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

route.post('/:id/login', verifyRoles(Roles.student_saveRoles), async (req, res) => {
  const student = await findManaged(req);
  if (student.status !== 'active') throw fail('STUDENT_NOT_ACTIVE');
  return res.json(await issueLogin(req, 'student', student));
});
//#endregion

//#region parents of a student
const relationship = z.enum(RELATIONSHIPS, 'REQUIRED');

/** Links a known parent, or the one with this phone, created when new. */
route.post('/:id/parents', verifyRoles(Roles.parent_saveRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const input = parse(
    z.object({
      parent_id: fields.optionalId,
      full_name: fields.optionalText(150),
      phone: fields.phone,
      relationship,
      is_primary: z.boolean().default(false),
    }),
    req.body
  );
  const student = await findManaged(req);
  const phone = phoneInput(input.phone, req.tenant.school.country_code);
  if (!input.parent_id && !phone) throw fail('INVALID_PHONE');

  const result = await inEnrollmentLock(schoolId, async (transaction) => {
    let found;
    if (input.parent_id) {
      const parent = await scoped(Parent, schoolId).findByPk(input.parent_id, { transaction });
      if (!parent) throw notFound();
      found = { parent, existed: true };
    } else {
      found = await findOrCreateParent(req, { full_name: input.full_name, phone }, transaction);
    }
    const link = { relationship: input.relationship, isPrimary: input.is_primary };
    await linkParent(req, student, found.parent, link, transaction);
    return found;
  });
  // With a known phone the name on file is kept, so the screen must show it.
  return res.status(201).json({ id: result.parent.id, full_name: result.parent.full_name, existed: result.existed });
});

async function findLink(req) {
  const student = await findManaged(req);
  const link = await scoped(ParentStudent, req.tenant.clientId).findOne({
    where: { student_id: student.id, parent_id: req.params.parentId },
    include: [{ model: Parent, as: 'parent' }],
  });
  if (!link) throw notFound();
  return link;
}

route.patch('/:id/parents/:parentId', verifyRoles(Roles.parent_saveRoles), async (req, res) => {
  const input = parse(z.object({ relationship, is_primary: z.boolean() }).partial(), req.body);
  const link = await findLink(req);
  const difference = changes(link, input);
  await inEnrollmentLock(req.tenant.clientId, async (transaction) => {
    if (input.is_primary) {
      await ParentStudent.update({ is_primary: false }, { where: { student_id: link.student_id }, transaction });
    }
    // `changed` compares with what was read before, so write it directly.
    await ParentStudent.update(input, { where: { id: link.id }, transaction });
    if (!difference) return;
    await audit(
      req,
      {
        action: 'student.parent.update',
        entity: 'student',
        entityId: link.student_id,
        oldValue: difference.oldValue,
        newValue: { parent: link.parent.full_name, ...difference.newValue },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

route.delete('/:id/parents/:parentId', verifyRoles(Roles.parent_saveRoles), async (req, res) => {
  const link = await findLink(req);
  await inEnrollmentLock(req.tenant.clientId, async (transaction) => {
    await link.destroy({ transaction });
    if (link.is_primary) {
      const next = await ParentStudent.findOne({
        where: { student_id: link.student_id },
        order: [['id', 'ASC']],
        transaction,
      });
      if (next) await next.update({ is_primary: true }, { transaction });
    }
    const oldValue = { parent: link.parent.full_name };
    await audit(
      req,
      { action: 'student.parent.unlink', entity: 'student', entityId: link.student_id, oldValue },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

module.exports = route;
