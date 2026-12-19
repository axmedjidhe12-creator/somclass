// The Excel layout of a student list: the template, the export and the import
// share it, so an exported file can be corrected and imported elsewhere.
const fs = require('fs');
const { parse: parseCsv } = require('csv-parse/sync');
const { default: readXlsx } = require('read-excel-file/node');
const { default: writeXlsx } = require('write-excel-file/node');
const { fail } = require('./errors');

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 2000;

// `so` and `en` are the headers we write. Everything in `also` is understood too.
const COLUMNS = [
  { key: 'student_code', so: 'Lambarka ardayga', en: 'Student number', also: ['student code', 'student id', 'id'], width: 18 },
  { key: 'full_name', so: 'Magaca oo buuxa', en: 'Full name', also: ['magaca', 'name', 'student name', 'magaca ardayga'], width: 30, required: true },
  { key: 'gender', so: 'Jinsiga', en: 'Gender', also: ['sex', 'jinsi'], width: 12, required: true },
  { key: 'date_of_birth', so: 'Taariikhda dhalashada', en: 'Date of birth', also: ['dob', 'birth date', 'dhalasho'], width: 22, date: true },
  { key: 'class', so: 'Fasalka', en: 'Class', also: ['fasal', 'grade'], width: 12 },
  { key: 'admission_date', so: 'Taariikhda la diiwaangeliyay', en: 'Admission date', also: ['taariikhda diiwaangelinta'], width: 26, date: true },
  { key: 'parent_name', so: 'Magaca waalidka', en: 'Parent name', also: ['parent', 'waalidka', 'guardian name'], width: 28 },
  { key: 'parent_phone', so: 'Telefoonka waalidka', en: 'Parent phone', also: ['phone', 'telefoon', 'telefoonka', 'mobile'], width: 22 },
  { key: 'relationship', so: 'Xiriirka', en: 'Relationship', also: ['xiriir'], width: 14 },
];

const GENDERS = { male: ['male', 'm', 'boy', 'lab', 'wiil', 'l'], female: ['female', 'f', 'girl', 'dheddig', 'dhedig', 'gabar', 'd'] };
const RELATIONSHIPS = {
  father: ['father', 'aabe', 'aabo', 'aabbe'],
  mother: ['mother', 'hooyo'],
  guardian: ['guardian', 'masuul', 'mas’uul', "mas'uul", 'waali'],
  other: ['other', 'kale'],
};
const WORDS = {
  so: { male: 'Lab', female: 'Dheddig', father: 'Aabe', mother: 'Hooyo', guardian: 'Masuul', other: 'Kale' },
  en: { male: 'Male', female: 'Female', father: 'Father', mother: 'Mother', guardian: 'Guardian', other: 'Other' },
};

const SHEETS = { so: ['Ardayda', 'Tilmaan'], en: ['Students', 'Instructions'] };
const INSTRUCTIONS = {
  so: (classes) => [
    'Arday kasta hal saf ku qor warqadda "Ardayda". Ha beddelin safka koowaad.',
    'Lambarka ardayga: ka tag haddii aadan lahayn; nidaamka ayaa u samaynaya.',
    'Magaca iyo jinsiga waa khasab. Jinsiga: Lab ama Dheddig.',
    'Taariikhaha: maalin/bil/sanad, tusaale 25/03/2014 (taariikhda miilaadiga).',
    `Fasalka: magaca saxda ah ee fasalka sannadka socda: ${classes.join(', ') || '(weli fasal lama samayn)'}.`,
    'Waalidka: magaca iyo telefoonka wada qor. Walaalaha isku telefoon qor, waxay noqonayaan hal waalid.',
    'Xiriirka: Aabe, Hooyo, Masuul ama Kale.',
    `Ugu badnaan ${MAX_ROWS} arday halkii fayl.`,
  ],
  en: (classes) => [
    'Write each student on one row of the "Students" sheet. Do not change the first row.',
    'Student number: leave it empty if you have none; the system creates one.',
    'Name and gender are required. Gender: Male or Female.',
    'Dates: day/month/year, for example 25/03/2014 (Gregorian calendar).',
    `Class: the exact name of a class of the active year: ${classes.join(', ') || '(no classes yet)'}.`,
    'Parent: give both name and phone. Use the same phone for brothers and sisters; they become one parent.',
    'Relationship: Father, Mother, Guardian or Other.',
    `At most ${MAX_ROWS} students per file.`,
  ],
};

const squash = (value) => String(value ?? '').trim().toLowerCase().replace(/[\s_*:]+/g, ' ').trim();
const lookup = (groups) => new Map(Object.entries(groups).flatMap(([key, words]) => words.map((word) => [word, key])));
const headerKeys = new Map(
  COLUMNS.flatMap(({ key, so, en, also }) => [squash(key), squash(so), squash(en), ...also].map((name) => [name, key]))
);
const genderOf = lookup(GENDERS);
const relationshipOf = lookup(RELATIONSHIPS);

//#region write
const asDate = (value) => value && new Date(`${value}T00:00:00Z`);

async function buildStudentWorkbook(rows, lang, classes) {
  const header = COLUMNS.map((column) => ({
    value: column[lang],
    fontWeight: 'bold',
    backgroundColor: '#E6F4F1',
  }));
  const body = rows.map((row) =>
    COLUMNS.map(({ key, date }) => {
      if (!row[key]) return null;
      if (date) return { value: asDate(row[key]), type: Date, format: 'dd/mm/yyyy' };
      return { value: WORDS[lang][row[key]] ?? String(row[key]), type: String };
    })
  );
  const sheets = [
    {
      sheet: SHEETS[lang][0],
      data: [header, ...body],
      columns: COLUMNS.map(({ width }) => ({ width })),
      stickyRowsCount: 1,
    },
  ];
  if (classes) {
    sheets.push({
      sheet: SHEETS[lang][1],
      data: INSTRUCTIONS[lang](classes).map((line) => [{ value: line, type: String, wrap: true }]),
      columns: [{ width: 100 }],
    });
  }
  return writeXlsx(sheets).toBuffer();
}
//#endregion

//#region read
/** A cell as text; Excel's own dates become YYYY-MM-DD. */
const cellText = (cell) => {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
  return String(cell).trim();
};

async function readGrid(content) {
  if (content.toString('latin1', 0, 2) === 'PK') {
    const [first] = await readXlsx(content);
    return first?.data ?? [];
  }
  if (content.includes(0)) throw fail('INVALID_FILE');
  const firstLine = content.toString('utf8').split('\n', 1)[0];
  // Excel writes ; in some countries
  const delimiter = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  return parseCsv(content, { bom: true, delimiter, relax_column_count: true, skip_empty_lines: true });
}

/** The rows of an uploaded list, as [{ line, full_name, gender, ... }] in text. */
async function readStudentSheet(file) {
  if (!file || Array.isArray(file) || file.size > MAX_BYTES) throw fail('INVALID_FILE');
  let grid;
  try {
    grid = await readGrid(await fs.promises.readFile(file.tempFilePath));
  } catch {
    throw fail('INVALID_FILE');
  }
  const start = grid.findIndex((row) => row.some((cell) => cellText(cell)));
  if (start < 0) throw fail('IMPORT_EMPTY');
  const keys = grid[start].map((cell) => headerKeys.get(squash(cellText(cell))));
  if (COLUMNS.some(({ key, required }) => required && !keys.includes(key))) throw fail('IMPORT_MISSING_COLUMNS');

  const rows = [];
  grid.slice(start + 1).forEach((cells, index) => {
    if (!cells.some((cell) => cellText(cell))) return;
    const row = { line: start + index + 2 };
    keys.forEach((key, column) => {
      if (key && row[key] === undefined) row[key] = cellText(cells[column]).slice(0, 255);
    });
    rows.push(row);
  });
  if (!rows.length) throw fail('IMPORT_EMPTY');
  if (rows.length > MAX_ROWS) throw fail('IMPORT_TOO_LARGE');
  return rows;
}

/** 25/03/2014, 25-3-2014 or 2014-03-25 as 2014-03-25; null when not a date. */
function readDate(text) {
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const iso = local
    ? `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')}`
    : text.replace(/[T ]00:00(:00)?(\.000)?Z?$/, '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  // 31 February would roll over into March
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}
//#endregion

module.exports = {
  buildStudentWorkbook,
  readStudentSheet,
  readDate,
  readGender: (text) => genderOf.get(squash(text)) ?? null,
  readRelationship: (text) => relationshipOf.get(squash(text)) ?? null,
};
