const express = require('express');
const { Op, fn, col } = require('sequelize');
const db = require('../database');
const AcademicYear = require('../models/AcademicYear');
const AttendanceRecord = require('../models/AttendanceRecord');
const Class = require('../models/Class');
const Enrollment = require('../models/Enrollment');
const Holiday = require('../models/Holiday');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const {
  today,
  activeYear,
  requireActiveYear,
  idsOf,
  nameOfUser,
  viewerOf,
  visibleClassWhere,
} = require('../utils/academicHelpers');
const { STATUSES, closedOn, studentsOn, classRates, frequentAbsentees } = require('../utils/attendanceHelpers');
const { audit } = require('../utils/audit');
const { fail, forbidden, notFound } = require('../utils/errors');
const { mainParents } = require('../utils/feeHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const attendance = express.Router();
const unlessBlank = (schema) => z.preprocess((value) => value || undefined, schema);
const may = (req, permission) => req.user.permissions.includes(permission);

/** Parents and students have attendance.view too, but only about themselves. */
const staffOnly = (req, res, next) => {
  if (!['office', 'teacher'].includes(viewerOf(req))) throw forbidden();
  next();
};

/** Main parents by student id, for those who may write to them. */
const contactsOf = (req, studentIds) =>
  may(req, 'messages.send') ? mainParents(req.tenant.clientId, studentIds) : new Map();

async function findClass(req, id) {
  const found = await scoped(Class, req.tenant.clientId).findByPk(id, {
    where: await visibleClassWhere(req),
    include: [{ model: AcademicYear, as: 'year' }],
  });
  if (!found) throw notFound();
  return found;
}

/** The error the caller would get on saving this day, or null. */
function refusalOf(req, found, date, closed) {
  if (!may(req, 'attendance.take')) return 'FORBIDDEN';
  if (!found.year.is_active) return 'CLASS_NOT_IN_ACTIVE_YEAR';
  if (date > today()) return 'DATE_IN_FUTURE';
  if (closed) return 'NOT_A_SCHOOL_DAY';
  if (date < today() && !may(req, 'attendance.edit_past')) return 'ATTENDANCE_DAY_CLOSED';
  return null;
}

//#region one day
/** The caller's classes on a day, and whether their attendance was taken. */
attendance.get('/classes', verifyRoles(Roles.attendance_viewRoles), staffOnly, async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { date = today() } = parse(z.object({ date: unlessBlank(fields.date.optional()) }), req.query);
  const year = await activeYear(schoolId);
  const classes = year
    ? await scoped(Class, schoolId).findAll({
        where: { ...(await visibleClassWhere(req)), academic_year_id: year.id },
        order: [
          ['grade_level', 'ASC'],
          ['name', 'ASC'],
        ],
      })
    : [];
  const ids = idsOf(classes, 'id');
  const count = [fn('COUNT', col('id')), 'total'];
  const [students, records, closed] = await Promise.all([
    scoped(Enrollment, schoolId).findAll({
      where: { class_id: ids, status: 'active' },
      attributes: ['class_id', count],
      group: ['class_id'],
      raw: true,
    }),
    scoped(AttendanceRecord, schoolId).findAll({
      where: { class_id: ids, date },
      attributes: ['class_id', 'status', count],
      group: ['class_id', 'status'],
      raw: true,
    }),
    closedOn(req.tenant.school, date),
  ]);
  return res.json({
    date,
    closed,
    classes: classes.map(({ id, name }) => {
      const own = records.filter((row) => row.class_id === id);
      const totalOf = (status) => Number(own.find((row) => row.status === status)?.total ?? 0);
      return {
        id,
        name,
        students: Number(students.find((row) => row.class_id === id)?.total ?? 0),
        taken: own.length > 0,
        ...Object.fromEntries(STATUSES.map((status) => [status, totalOf(status)])),
      };
    }),
  });
});

attendance.get('/', verifyRoles(Roles.attendance_viewRoles), staffOnly, async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { classId, date = today() } = parse(
    z.object({ classId: fields.id, date: unlessBlank(fields.date.optional()) }),
    req.query
  );
  const found = await findClass(req, classId);
  const [students, records, closed] = await Promise.all([
    studentsOn(schoolId, found.id, date),
    scoped(AttendanceRecord, schoolId).findAll({ where: { class_id: found.id, date }, order: [['updatedAt', 'ASC']] }),
    closedOn(req.tenant.school, date),
  ]);
  const last = records.at(-1);
  const marker = last && (await scoped(User, schoolId).findByPk(last.marked_by));
  const recordOf = new Map(records.map((row) => [row.student_id, row]));
  // To tell the parent with one tap; the other numbers are not needed here
  const away = records.filter(({ status }) => status === 'absent' || status === 'late');
  const parents = await contactsOf(req, idsOf(away, 'student_id'));
  return res.json({
    class: { id: found.id, name: found.name },
    date,
    closed,
    refused: refusalOf(req, found, date, closed),
    taken: last ? { by: nameOfUser(marker), at: last.updatedAt } : null,
    students: students.map(({ id, full_name, student_code }) => ({
      id,
      full_name,
      student_code,
      // null: not taken yet
      status: recordOf.get(id)?.status ?? null,
      note: recordOf.get(id)?.note ?? null,
      parent: parents.get(id) ?? null,
    })),
  });
});

const recordSchema = z.object({
  student_id: fields.id,
  status: z.enum(STATUSES, 'REQUIRED'),
  note: fields.optionalText(255),
});
const saveSchema = z.object({
  class_id: fields.id,
  date: fields.date,
  records: z.array(recordSchema, 'REQUIRED').min(1, 'REQUIRED').max(500),
});

/** Saves the whole sheet at once; saving again replaces it. */
attendance.put('/', verifyRoles(Roles.attendance_takeRoles), staffOnly, async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { class_id: classId, date, records } = parse(saveSchema, req.body);
  const found = await findClass(req, classId);
  const refused = refusalOf(req, found, date, await closedOn(req.tenant.school, date));
  if (refused) throw fail(refused);

  await db.transaction(async (transaction) => {
    // One save at a time per class, so the log of an earlier day is right
    await Class.findByPk(found.id, { transaction, lock: transaction.LOCK.UPDATE });
    const students = new Map((await studentsOn(schoolId, found.id, date, transaction)).map((row) => [row.id, row]));
    if (records.some((row) => !students.has(row.student_id))) throw fail('STUDENT_NOT_IN_CLASS');
    const existing = await scoped(AttendanceRecord, schoolId).findAll({ where: { class_id: found.id, date }, transaction });

    await AttendanceRecord.bulkCreate(
      records.map(({ student_id, status, note }) => ({
        record_client_id: schoolId,
        class_id: found.id,
        date,
        student_id,
        status,
        note: status === 'present' ? null : (note ?? null),
        marked_by: req.user.id,
      })),
      { updateOnDuplicate: ['status', 'note', 'marked_by', 'updatedAt'], transaction }
    );

    if (date === today()) return;
    const before = new Map(existing.map((row) => [row.student_id, row.status]));
    const changed = records.filter((row) => before.get(row.student_id) !== row.status);
    if (!changed.length) return;
    // A day entered afterwards has nothing to compare with: its size says enough
    const list = (statusOf) =>
      existing.length
        ? changed.map((row) => `${students.get(row.student_id).full_name}: ${statusOf(row) ?? '–'}`)
        : undefined;
    await audit(
      req,
      {
        action: 'attendance.edit_past',
        entity: 'class',
        entityId: found.id,
        oldValue: { attendance: list((row) => before.get(row.student_id)) },
        newValue: { date, students: changed.length, attendance: list((row) => row.status) },
      },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

//#region reports
const reportFields = {
  from: unlessBlank(fields.date.optional()),
  to: unlessBlank(fields.date.optional()),
  classId: fields.optionalId,
};

/** The days and classes a report is about: by default this month. */
async function scopeOf(req, { from, to, classId }) {
  const schoolId = req.tenant.clientId;
  const year = await requireActiveYear(schoolId);
  const end = to ?? today();
  const start = from ?? `${end.slice(0, 7)}-01`;
  if (start > end) throw fail('INVALID_DATES');
  const classes = await scoped(Class, schoolId).findAll({
    where: { [Op.and]: [await visibleClassWhere(req), { academic_year_id: year.id }, classId ? { id: classId } : {}] },
    attributes: ['id'],
  });
  return { from: start, to: end, classIds: idsOf(classes, 'id') };
}

attendance.get('/reports/class', verifyRoles(Roles.attendance_reportRoles), staffOnly, async (req, res) => {
  const scope = await scopeOf(req, parse(z.object(reportFields), req.query));
  return res.json({ from: scope.from, to: scope.to, ...(await classRates(req.tenant.school, scope)) });
});

attendance.get('/reports/chronic', verifyRoles(Roles.attendance_reportRoles), staffOnly, async (req, res) => {
  const min = unlessBlank(z.coerce.number().int().min(1).max(200).default(3));
  const query = parse(z.object({ ...reportFields, min }), req.query);
  const scope = await scopeOf(req, query);
  const rows = await frequentAbsentees(req.tenant.school, { ...scope, min: query.min });
  const parents = await contactsOf(req, idsOf(rows, 'id'));
  return res.json({
    from: scope.from,
    to: scope.to,
    rows: rows.map((row) => ({ ...row, parent: parents.get(row.id) ?? null })),
  });
});
//#endregion

//#region holidays
const holidays = express.Router();

/** Those of the active year. */
holidays.get('/', verifyRoles(Roles.holiday_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const year = await activeYear(schoolId);
  if (!year) return res.json([]);
  return res.json(
    await scoped(Holiday, schoolId).findAll({
      where: { start_date: { [Op.lte]: year.end_date }, end_date: { [Op.gte]: year.start_date } },
      order: [['start_date', 'ASC']],
    })
  );
});

holidays.post('/', verifyRoles(Roles.holiday_saveRoles), async (req, res) => {
  const input = parse(
    z.object({ name: fields.text(80), start_date: fields.date, end_date: fields.optionalDate }),
    req.body
  );
  // One day when no end is given
  const values = { ...input, end_date: input.end_date ?? input.start_date };
  if (values.end_date < values.start_date) throw fail('INVALID_DATES');
  const created = await scoped(Holiday, req.tenant.clientId).create(values);
  await audit(req, { action: 'academic.holiday.create', entity: 'holiday', entityId: created.id, newValue: values });
  return res.status(201).json({ id: created.id });
});

holidays.delete('/:id', verifyRoles(Roles.holiday_saveRoles), async (req, res) => {
  const found = await scoped(Holiday, req.tenant.clientId).findByPk(req.params.id);
  if (!found) throw notFound();
  const { name, start_date, end_date } = found;
  await found.destroy();
  const oldValue = { name, start_date, end_date };
  await audit(req, { action: 'academic.holiday.delete', entity: 'holiday', entityId: found.id, oldValue });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

module.exports = { attendance, holidays };
