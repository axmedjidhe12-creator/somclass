// All the data of a school as Excel files, one per subject (FR-SET-04).
const { QueryTypes } = require('sequelize');
const db = require('../database');
const { buildSheet, count, date, money, text } = require('./reportSheet');

const select = (sql, replacements) => db.query(sql, { replacements, type: QueryTypes.SELECT });

// The database keeps these as English words
const WORDS = {
  male: 'Lab',
  female: 'Dheddig',
  active: 'Dhigta',
  transferred: 'Dugsi kale u wareegay',
  graduated: 'Qalinjabiyay',
  withdrawn: 'Ka baxay',
  unpaid: 'Lama bixin',
  partial: 'Qayb',
  paid: 'La bixiyay',
  void: 'La buriyay',
  valid: 'Sax',
  cancelled: "La baabi'iyay",
  cash: 'Kaash',
  bank: 'Bangi',
  mobile_money: 'Mobile money',
  draft: 'Waa la gelinayaa',
  submitted: 'Waa la gudbiyay',
  published: 'Waa la daabacay',
};
const ATTENDANCE = [
  { key: 'present', so: ['J', 'Jooga'], en: ['P', 'Present'] },
  { key: 'absent', so: ['M', 'Maqan'], en: ['A', 'Absent'] },
  { key: 'late', so: ['D', 'Daahay'], en: ['L', 'Late'] },
  { key: 'excused', so: ['F', 'Fasax'], en: ['E', 'Excused'] },
];

const STUDENT = [text('student_code', 'Lambarka', 'Number', 18), text('full_name', 'Ardayga', 'Student', 30)];
const CLASS = text('class_name', 'Fasalka', 'Class', 12);
const STATUS = text('status', 'Xaaladda', 'Status', 16);

// rows(school, year). Payments and people are those of every year.
const DATASETS = {
  students: {
    so: 'Ardayda',
    en: 'Students',
    columns: [
      ...STUDENT,
      text('gender', 'Jinsiga', 'Gender', 12),
      date('date_of_birth', 'Taariikhda dhalashada', 'Date of birth'),
      date('admission_date', 'La diiwaangeliyay', 'Admitted'),
      CLASS,
      STATUS,
      text('parents', 'Waalidka', 'Parents', 50),
    ],
    rows: (school, year) =>
      select(
        `SELECT s.student_code, s.full_name, s.gender, s.date_of_birth, s.admission_date, s.status,
           (SELECT c.name FROM Enrollments e JOIN Classes c ON c.id = e.class_id
            WHERE e.student_id = s.id AND e.academic_year_id = :year ORDER BY e.id DESC LIMIT 1) class_name,
           (SELECT GROUP_CONCAT(CONCAT(p.full_name, ' ', p.phone) ORDER BY ps.is_primary DESC SEPARATOR ', ')
            FROM ParentStudents ps JOIN Parents p ON p.id = ps.parent_id WHERE ps.student_id = s.id) parents
         FROM Students s WHERE s.record_client_id = :school ORDER BY s.full_name, s.id`,
        { school, year }
      ),
  },
  parents: {
    so: 'Waalidiinta',
    en: 'Parents',
    columns: [
      text('full_name', 'Magaca', 'Name', 30),
      text('phone', 'Telefoonka', 'Phone', 18),
      text('children', 'Carruurta', 'Children', 60),
    ],
    rows: (school) =>
      select(
        `SELECT p.full_name, p.phone,
           GROUP_CONCAT(CONCAT(s.full_name, ' (', s.student_code, ')') ORDER BY s.full_name SEPARATOR ', ') children
         FROM Parents p LEFT JOIN ParentStudents ps ON ps.parent_id = p.id LEFT JOIN Students s ON s.id = ps.student_id
         WHERE p.record_client_id = :school GROUP BY p.id, p.full_name, p.phone ORDER BY p.full_name, p.id`,
        { school }
      ),
  },
  invoices: {
    so: 'Biilasha',
    en: 'Invoices',
    columns: [
      ...STUDENT,
      CLASS,
      text('period', 'Muddada', 'Period', 18),
      text('item', 'Nooca lacagta', 'Fee', 22),
      money('gross', 'Qiimaha', 'Price'),
      money('discount', 'Qiimo-dhimis', 'Discount'),
      money('net', 'La rabo', 'To pay'),
      money('paid', 'La bixiyay', 'Paid'),
      date('due_date', 'Ugu dambayn', 'Due'),
      STATUS,
    ],
    rows: (school, year) =>
      select(
        `SELECT s.student_code, s.full_name, c.name class_name, b.name period, f.name item,
           l.gross, l.discount, l.net, l.paid, l.due_date, l.status
         FROM InvoiceLines l
         JOIN Students s ON s.id = l.student_id
         JOIN BillingPeriods b ON b.id = l.billing_period_id
         JOIN FeeItems f ON f.id = l.fee_item_id
         LEFT JOIN Classes c ON c.id = l.class_id
         WHERE l.record_client_id = :school AND b.academic_year_id = :year
         ORDER BY b.start_date, s.full_name, l.id`,
        { school, year }
      ),
  },
  payments: {
    so: 'Lacag-bixinta',
    en: 'Payments',
    columns: [
      text('receipt_no', 'Rasiidka', 'Receipt', 20),
      date('paid_on', 'Taariikhda', 'Date'),
      ...STUDENT,
      CLASS,
      money('amount', 'Lacagta', 'Amount'),
      text('method', 'Habka', 'Method', 16),
      text('reference', 'Tixraac', 'Reference', 20),
      text('cashier', 'Qofka qabtay', 'Received by', 24),
      STATUS,
      text('cancel_reason', 'Sababta loo baabi\'iyay', 'Reason for cancelling', 30),
    ],
    rows: (school) =>
      select(
        `SELECT p.receipt_no, p.paid_on, s.student_code, s.full_name, c.name class_name, p.amount, p.method, p.reference,
           TRIM(CONCAT(u.first_name, ' ', u.last_name)) cashier, p.status, p.cancel_reason
         FROM Payments p
         JOIN Students s ON s.id = p.student_id
         JOIN Users u ON u.id = p.received_by
         LEFT JOIN Classes c ON c.id = p.class_id
         WHERE p.record_client_id = :school ORDER BY p.id`,
        { school }
      ),
  },
  grades: {
    so: 'Dhibcaha',
    en: 'Grades',
    columns: [
      ...STUDENT,
      CLASS,
      text('term', 'Teeramka', 'Term', 16),
      text('subject', 'Maaddada', 'Subject', 22),
      text('scores', 'Qaybaha', 'Scores', 60),
      { ...count('total', 'Wadarta', 'Total'), number: '0.0' },
      STATUS,
    ],
    rows: (school, year) =>
      select(
        `SELECT s.student_code, s.full_name, c.name class_name, t.name term, j.name subject,
           GROUP_CONCAT(CONCAT(g.name, ': ', e.score + 0E0) ORDER BY g.sequence SEPARATOR ', ') scores,
           SUM(e.score) total, MAX(x.status) status
         FROM GradeEntries e
         JOIN Students s ON s.id = e.student_id
         JOIN ClassSubjects cs ON cs.id = e.class_subject_id
         JOIN Classes c ON c.id = cs.class_id
         JOIN Subjects j ON j.id = cs.subject_id
         JOIN Terms t ON t.id = e.term_id
         JOIN GradingComponents g ON g.id = e.component_id
         JOIN GradeSubmissions x ON x.class_subject_id = e.class_subject_id AND x.term_id = e.term_id
         WHERE e.record_client_id = :school AND c.academic_year_id = :year
         GROUP BY s.id, s.student_code, s.full_name, c.id, c.name, c.grade_level, t.id, t.name, t.sequence, j.id, j.name
         ORDER BY t.sequence, c.grade_level, c.name, s.full_name, s.id, j.name`,
        { school, year }
      ),
  },
  attendance: {
    so: 'Xaadiriska',
    en: 'Attendance',
    rows: (school, year) =>
      select(
        `SELECT a.student_id, a.class_id, a.date, a.status, s.student_code, s.full_name, c.name class_name
         FROM AttendanceRecords a
         JOIN Students s ON s.id = a.student_id
         JOIN Classes c ON c.id = a.class_id
         WHERE a.record_client_id = :school AND c.academic_year_id = :year
         ORDER BY c.grade_level, c.name, s.full_name, s.id, a.date`,
        { school, year }
      ),
  },
};

/** One row per student and class, with a column per day and a letter in it. */
function attendanceTable(records, lang) {
  const letters = Object.fromEntries(ATTENDANCE.map((status) => [status.key, status[lang][0]]));
  const rows = new Map();
  for (const { student_id, class_id, date: day, status, ...about } of records) {
    const key = `${class_id}:${student_id}`;
    if (!rows.has(key)) rows.set(key, { ...about, present: 0, absent: 0, late: 0, excused: 0 });
    const row = rows.get(key);
    row[day] = letters[status];
    row[status] += 1;
  }
  const label = ([letter, name]) => `${name} (${letter})`;
  const days = [...new Set(records.map((record) => record.date))].sort();
  return {
    rows: [...rows.values()],
    columns: [
      CLASS,
      ...STUDENT,
      ...ATTENDANCE.map(({ key, so, en }) => count(key, label(so), label(en))),
      ...days.map((day) => text(day, day, day, 11)),
    ],
  };
}

const inSomali = (row) => {
  const copy = { ...row };
  for (const key of ['gender', 'status', 'method']) copy[key] = WORDS[copy[key]] ?? copy[key];
  return copy;
};

async function exportData(schoolId, dataset, yearId, lang) {
  const { columns, rows: load, [lang]: sheet } = DATASETS[dataset];
  const found = await load(schoolId, yearId ?? 0);
  if (dataset === 'attendance') return buildSheet({ sheet, lang, ...attendanceTable(found, lang) });
  return buildSheet({ sheet, lang, columns, rows: lang === 'so' ? found.map(inSomali) : found });
}

module.exports = { DATASETS: Object.keys(DATASETS), exportData };
