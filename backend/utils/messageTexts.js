// The messages SOMclass can prepare. A school may replace each text; these are
// the ones it starts with. `needs`: the permission for the facts in the message.
const COMMON = ['parent_name', 'student_name', 'class_name', 'school_name'];

const MESSAGES = {
  general: {
    placeholders: COMMON,
    so: 'Salaan {parent_name},\n\n\n{school_name}',
    en: 'Hello {parent_name},\n\n\n{school_name}',
  },
  fee_reminder: {
    needs: ['fees.invoices.view'],
    placeholders: [...COMMON, 'amount', 'month'],
    so: 'Salaan {parent_name},\nWaxaan ku xasuusinaynaa in lacagta dugsiga ee {student_name} ay ka dhiman tahay {amount} ({month}).\nMahadsanid.\n{school_name}',
    en: 'Dear {parent_name},\nThis is a reminder that {amount} of the school fees of {student_name} is still to be paid ({month}).\nThank you.\n{school_name}',
  },
  receipt: {
    needs: ['fees.payments.view'],
    placeholders: [...COMMON, 'amount', 'date', 'receipt_no', 'balance'],
    so: '{school_name}\nRasiidh {receipt_no}\nArdayga: {student_name}\nLa bixiyay: {amount} ({date})\nWeli lagu leeyahay: {balance}\nMahadsanid.',
    en: '{school_name}\nReceipt {receipt_no}\nStudent: {student_name}\nPaid: {amount} ({date})\nStill owed: {balance}\nThank you.',
  },
  absent: {
    needs: ['attendance.view', 'attendance.take'],
    placeholders: [...COMMON, 'date'],
    so: 'Salaan {parent_name}, waxaan ku ogeysiinaynaa in {student_name} aan dugsiga lagu arag {date}. Fadlan sababta noo soo sheeg. {school_name}',
    en: 'Hello {parent_name}, {student_name} was not at school on {date}. Please let us know the reason. {school_name}',
  },
  late: {
    needs: ['attendance.view', 'attendance.take'],
    placeholders: [...COMMON, 'date'],
    so: 'Salaan {parent_name}, waxaan ku ogeysiinaynaa in imaatinka {student_name} ee dugsiga uu dib u dhacay {date}. {school_name}',
    en: 'Hello {parent_name}, {student_name} arrived late at school on {date}. {school_name}',
  },
  often_absent: {
    needs: ['attendance.reports.view', 'attendance.view'],
    placeholders: [...COMMON, 'count'],
    so: 'Salaan {parent_name}, {student_name} dugsiga laguma arag {count} maalmood muddadii dambe. Fadlan nala soo xidhiidh si aan uga wada hadalno. {school_name}',
    en: 'Hello {parent_name}, {student_name} was absent from school on {count} days recently. Please contact us so that we can talk about it. {school_name}',
  },
  results: {
    needs: ['reportcards.view'],
    placeholders: [...COMMON, 'term', 'average'],
    so: 'Salaan {parent_name}, natiijada {student_name} ee {term} way soo baxday. Celceliska: {average} / 100. Warqadda natiijada waxaad ka heli kartaa SOMclass ama dugsiga. {school_name}',
    en: 'Hello {parent_name}, the results of {student_name} for {term} are ready. Average: {average} / 100. You can get the report card in SOMclass or at the school. {school_name}',
  },
};

const PLACEHOLDER = /\{([^{}]*)\}/g;

/** Placeholders in a text that this message cannot fill. */
const unknownIn = (key, body) =>
  [...body.matchAll(PLACEHOLDER)].map(([, name]) => name).filter((name) => !MESSAGES[key].placeholders.includes(name));

const fill = (body, facts) => body.replace(PLACEHOLDER, (whole, name) => facts[name] ?? '');

module.exports = { MESSAGES, unknownIn, fill };
