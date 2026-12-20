// Lists as Excel files. Amounts and dates are real ones, so Excel can sum and sort them.
const { default: writeXlsx } = require('write-excel-file/node');

const money = (key, so, en) => ({ key, so, en, width: 16, number: '#,##0.00' });
const count = (key, so, en) => ({ key, so, en, width: 16, number: '0' });
const text = (key, so, en, width = 24) => ({ key, so, en, width });
const date = (key, so, en) => ({ key, so, en, width: 18, date: true });

const AMOUNTS = [
  count('students', 'Arday', 'Students'),
  money('gross', 'Wadarta biilka', 'Billed'),
  money('discount', 'Qiimo-dhimis', 'Discount'),
  money('net', 'La filayo', 'Expected'),
  money('paid', 'La helay', 'Collected'),
  money('outstanding', 'Hadhay', 'Outstanding'),
];

const SHEETS = {
  outstanding: {
    so: 'Deynta',
    en: 'Outstanding',
    columns: [
      text('full_name', 'Ardayga', 'Student', 30),
      text('student_code', 'Lambarka', 'Number', 18),
      text('class_name', 'Fasalka', 'Class', 12),
      count('overdue_periods', 'Bilo dib u dhacay', 'Months overdue'),
      money('overdue', 'Dib u dhacay', 'Overdue'),
      money('owed', 'Wadarta deynta', 'Total owed'),
      text('parent_name', 'Waalidka', 'Parent', 28),
      text('parent_phone', 'Telefoonka', 'Phone', 18),
    ],
  },
  daily: {
    so: 'Ururinta',
    en: 'Collections',
    columns: [
      text('name', 'Shaqaalaha', 'Staff', 28),
      count('payments', 'Rasiidhada', 'Receipts'),
      money('cash', 'Kaash', 'Cash'),
      money('bank', 'Bangi', 'Bank'),
      money('mobile_money', 'Mobile money', 'Mobile money'),
      money('total', 'Wadarta', 'Total'),
    ],
  },
  period: {
    so: 'Bisha',
    en: 'By month',
    columns: [text('name', 'Muddada', 'Period'), ...AMOUNTS],
  },
  'by-class': {
    so: 'Fasalka',
    en: 'By class',
    columns: [text('name', 'Fasalka', 'Class'), ...AMOUNTS],
  },
};

const cell = ({ key, number, date: isDate }, row, style) => {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (isDate) return { value: new Date(`${value}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy', ...style };
  return number ? { value: Number(value), type: Number, format: number, ...style } : { value: String(value), type: String, ...style };
};

/** One sheet. With totals, a last row of sums. */
function buildSheet({ sheet, columns, rows, totals, lang }) {
  const bold = { fontWeight: 'bold' };
  const header = columns.map((column) => ({ value: column[lang], backgroundColor: '#E6F4F1', ...bold }));
  const body = rows.map((row) => columns.map((column) => cell(column, row)));
  const sum = totals && columns.map((column, index) =>
    index ? cell(column, totals, bold) : { value: lang === 'so' ? 'Wadarta' : 'Total', type: String, ...bold }
  );
  return writeXlsx([
    {
      sheet,
      data: [header, ...body, ...(sum ? [sum] : [])],
      columns: columns.map(({ width }) => ({ width })),
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}

/** rows and totals as in utils/feeReports.js */
function buildWorkbook(report, rows, totals, lang) {
  const { columns, [lang]: sheet } = SHEETS[report];
  const flat = rows.map((row) => ({ ...row, parent_name: row.parent?.name, parent_phone: row.parent?.phone }));
  return buildSheet({ sheet, columns, rows: flat, totals, lang });
}

module.exports = { buildWorkbook, buildSheet, money, count, text, date };
