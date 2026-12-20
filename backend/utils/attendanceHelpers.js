const { Op, QueryTypes } = require('sequelize');
const db = require('../database');
const Enrollment = require('../models/Enrollment');
const Holiday = require('../models/Holiday');
const Student = require('../models/Student');
const { scoped } = require('./tenantScope');

const STATUSES = ['present', 'absent', 'late', 'excused'];

/** 1 (Monday) to 7 (Sunday) of YYYY-MM-DD. */
const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/** Why there is no school on this day: { type, name }, or null when there is. */
async function closedOn(school, date) {
  const holiday = await scoped(Holiday, school.id).findOne({
    where: { start_date: { [Op.lte]: date }, end_date: { [Op.gte]: date } },
  });
  if (holiday) return { type: 'holiday', name: holiday.name };
  return school.weekend_days.includes(weekdayOf(date)) ? { type: 'weekend', name: null } : null;
}

/** Students of a class on a day, by name; also those who have left since. */
async function studentsOn(schoolId, classId, date, transaction) {
  const places = await scoped(Enrollment, schoolId).findAll({
    where: {
      class_id: classId,
      start_date: { [Op.lte]: date },
      // On the day of a move the student belongs to the new class
      [Op.or]: [{ status: 'active' }, { end_date: { [Op.gt]: date } }],
    },
    include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'student_code'] }],
    order: [[{ model: Student, as: 'student' }, 'full_name', 'ASC']],
    transaction,
  });
  return [...new Map(places.map(({ student }) => [student.id, student])).values()];
}

//#region counting
/** Counts with the share of days somebody was there, on time or late, in whole percents. */
const withRate = (row) => {
  const counts = Object.fromEntries([...STATUSES, 'total'].map((key) => [key, Number(row[key] ?? 0)]));
  const rate = counts.total ? Math.round(((counts.present + counts.late) / counts.total) * 100) : null;
  return { ...row, ...counts, rate };
};

const sumUp = (rows) =>
  withRate(
    Object.fromEntries([...STATUSES, 'total'].map((key) => [key, rows.reduce((sum, row) => sum + Number(row[key]), 0)]))
  );

const countDays = (days) =>
  withRate({
    ...Object.fromEntries(STATUSES.map((status) => [status, days.filter((day) => day.status === status).length])),
    total: days.length,
  });
//#endregion

//#region reports
// Weekends and holidays never count, also when they became one later (BR-13).
const COUNTED = `a.record_client_id = :school AND a.date BETWEEN :from AND :to
  AND WEEKDAY(a.date) + 1 NOT IN (:weekend)
  AND NOT EXISTS (SELECT 1 FROM Holidays h
    WHERE h.record_client_id = a.record_client_id AND a.date BETWEEN h.start_date AND h.end_date)`;
const COUNTS = `${STATUSES.map((status) => `SUM(a.status = '${status}') ${status}`).join(', ')}, COUNT(*) total`;

const select = (school, sql, replacements) =>
  db.query(sql, {
    // An empty list is not valid SQL; no day has number 0
    replacements: { school: school.id, weekend: [0, ...school.weekend_days], ...replacements },
    type: QueryTypes.SELECT,
  });

/** Counts per class between two days, for the given classes. */
async function classRates(school, { from, to, classIds }) {
  if (!classIds.length) return { rows: [], totals: sumUp([]) };
  const rows = await select(
    school,
    `SELECT c.id, c.name, COUNT(DISTINCT a.date) days, ${COUNTS}
     FROM AttendanceRecords a JOIN Classes c ON c.id = a.class_id
     WHERE ${COUNTED} AND a.class_id IN (:classIds)
     GROUP BY c.id, c.name, c.grade_level ORDER BY c.grade_level, c.name`,
    { from, to, classIds }
  );
  return { rows: rows.map(withRate), totals: sumUp(rows) };
}

/** Students absent at least `min` times between two days, most often first. */
async function frequentAbsentees(school, { from, to, classIds, min }) {
  if (!classIds.length) return [];
  const rows = await select(
    school,
    `SELECT s.id, s.full_name, s.student_code, MAX(c.name) class_name, ${COUNTS}
     FROM AttendanceRecords a JOIN Students s ON s.id = a.student_id JOIN Classes c ON c.id = a.class_id
     WHERE ${COUNTED} AND a.class_id IN (:classIds) AND s.status = 'active'
     GROUP BY s.id, s.full_name, s.student_code
     HAVING SUM(a.status = 'absent') >= :min
     ORDER BY absent DESC, s.full_name LIMIT 200`,
    { from, to, classIds, min }
  );
  return rows.map(withRate);
}

/** The days of some students, oldest first: student id to [{ date, status, note }]. */
async function daysOfStudents(school, studentIds, from, to) {
  if (!studentIds.length) return new Map();
  const rows = await select(
    school,
    `SELECT a.student_id, a.date, a.status, a.note FROM AttendanceRecords a
     WHERE ${COUNTED} AND a.student_id IN (:studentIds) ORDER BY a.date, a.id`,
    { from, to, studentIds }
  );
  // After a move on the same day two classes have a record: the last one counts
  const days = new Map(studentIds.map((id) => [id, new Map()]));
  for (const { student_id, ...day } of rows) days.get(student_id).set(day.date, day);
  return new Map([...days].map(([id, own]) => [id, [...own.values()]]));
}

const studentDays = async (school, studentId, from, to) =>
  (await daysOfStudents(school, [studentId], from, to)).get(studentId);
//#endregion

module.exports = { STATUSES, weekdayOf, closedOn, studentsOn, countDays, classRates, frequentAbsentees, daysOfStudents, studentDays };
