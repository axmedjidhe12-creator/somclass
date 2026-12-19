// Fee reports as Excel files. Amounts are real numbers, so they can be summed.
const { default: writeXlsx } = require('write-excel-file/node');

const money = (key, so, en) => ({ key, so, en, width: 16, number: '#,##0.00' });
const count = (key, so, en) => ({ key, so, en, width: 16, number: '0' });
const text = (key, so, en, width = 24) => ({ key, so, en, width });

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

const cell = ({ key, number }, row, style) => {
  const value = row[key];
  if (value === null || value === undefined) return null;
  return number ? { value: Number(value), type: Number, format: number, ...style } : { value: String(value), type: String, ...style };
};

/** rows and totals as in utils/feeReports.js */
async function buildWorkbook(report, rows, totals, lang) {
  const { columns, [lang]: sheet } = SHEETS[report];
  const bold = { fontWeight: 'bold' };
  const header = columns.map((column) => ({ value: column[lang], backgroundColor: '#E6F4F1', ...bold }));
  const body = rows.map((row) => {
    const flat = { ...row, parent_name: row.parent?.name, parent_phone: row.parent?.phone };
    return columns.map((column) => cell(column, flat));
  });
  const sum = columns.map((column, index) =>
    index ? cell(column, totals, bold) : { value: lang === 'so' ? 'Wadarta' : 'Total', type: String, ...bold }
  );
  return writeXlsx([
    {
      sheet,
      data: [header, ...body, sum],
      columns: columns.map(({ width }) => ({ width })),
      stickyRowsCount: 1,
    },
  ]).toBuffer();
}

module.exports = { buildWorkbook };
