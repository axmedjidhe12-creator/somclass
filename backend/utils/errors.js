/** An expected failure: its message is safe to show to the user. */
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Every failure a user can meet. The browser translates `code`; `message` is
// the English fallback. Keep in step with `errors` in frontend/src/i18n.
const FAILURES = {
  LOGIN_FAILED: [401, 'Incorrect school code, username or password.'],
  PLATFORM_LOGIN_FAILED: [401, 'Incorrect username or password.'],
  ACCOUNT_LOCKED: [429, 'Too many failed attempts. Try again in 15 minutes.'],
  ACCOUNT_INACTIVE: [403, 'This account is deactivated. Contact your school administrator.'],
  SCHOOL_SUSPENDED: [403, 'This school is suspended. Contact SOMclass support.'],
  RATE_LIMITED: [429, 'Too many attempts. Wait a minute and try again.'],
  UNAUTHENTICATED: [401, 'Please sign in again.'],
  PASSWORD_CHANGE_REQUIRED: [403, 'Change your temporary password before continuing.'],
  TWO_FACTOR_SETUP_REQUIRED: [403, 'Set up the second sign-in step before continuing.'],
  FORBIDDEN: [403, 'You do not have permission to do this.'],
  NOT_FOUND: [404, 'Not found.'],

  REQUIRED: [400, 'Fill in all required fields.'],
  INVALID_USERNAME: [400, 'Username: 3 to 60 letters or numbers, starting with a letter. No spaces.'],
  INVALID_PHONE: [400, 'This phone number is not valid.'],
  INVALID_EMAIL: [400, 'This email address is not valid.'],
  INVALID_SCHOOL_CODE: [400, 'School code: 2 to 20 letters or numbers, no spaces.'],
  INVALID_IMAGE: [400, 'Choose a JPG, PNG or WebP image of at most 2 MB.'],
  REASON_REQUIRED: [400, 'Write a reason of at least 5 characters.'],

  PASSWORD_TOO_SHORT: [400, 'The password is too short: at least 8 characters, 12 for administrators.'],
  PASSWORD_TOO_LONG: [400, 'The password is too long.'],
  PASSWORD_TOO_COMMON: [400, 'This password is too common. Choose another one.'],
  PASSWORD_UNCHANGED: [400, 'The new password must be different from the current one.'],
  PASSWORD_INCORRECT: [400, 'The current password is incorrect.'],
  CODE_INCORRECT: [400, 'The code is wrong or was used already. Wait for the next one and try again.'],
  TWO_FACTOR_IS_ON: [409, 'The second sign-in step is already on. Turn it off first.'],

  INVALID_DATE: [400, 'This date is not valid.'],
  INVALID_DATES: [400, 'The end date must be after the start date.'],
  INVALID_DATE_OF_BIRTH: [400, 'The date of birth is not valid.'],
  INVALID_STUDENT_CODE: [400, 'Student number: letters, numbers, dots, dashes and slashes only.'],
  INVALID_FILE: [400, 'Choose an Excel (.xlsx) or CSV file of at most 2 MB.'],
  IMPORT_EMPTY: [400, 'The file has no students.'],
  IMPORT_TOO_LARGE: [400, 'The file has too many rows. Import at most 2000 at a time.'],
  IMPORT_MISSING_COLUMNS: [400, 'The file is missing required columns. Use the template.'],

  INVALID_AMOUNT: [400, 'Write an amount above zero, with at most two decimals.'],
  INVALID_PERCENT: [400, 'A percentage cannot be more than 100.'],
  INVALID_DUE_DATE: [400, 'The due date cannot be before the start date.'],
  INVALID_PAYMENT_DATE: [400, 'The payment date cannot be in the future.'],
  INVALID_RECEIPT_PREFIX: [400, 'Receipt prefix: 1 to 10 letters or numbers, no spaces.'],
  LONG_REASON_REQUIRED: [400, 'Write a reason of at least 10 characters.'],
  DISCOUNT_NEEDS_ITEM: [400, 'Choose the fee item this fixed discount is for.'],
  IDEMPOTENCY_KEY_REQUIRED: [400, 'The request has no Idempotency-Key. Reload the page and try again.'],

  INVALID_SCORE: [400, 'A score lies between 0 and the highest mark, in steps of 0.5.'],
  TEMPLATE_NOT_100: [400, 'The marks of a template must add up to exactly 100.'],
  INVALID_BANDS: [400, 'Give each grade its own lowest mark from 0 to 100. One of them must start at 0.'],
  UNKNOWN_PLACEHOLDER: [400, 'The text has a {word} that this message cannot fill. Use only the ones listed.'],
  DATE_IN_FUTURE: [400, 'Attendance cannot be taken for a day to come.'],

  TERM_OUTSIDE_YEAR: [409, 'Terms must lie within the academic year.'],
  TERMS_OVERLAP: [409, 'Terms cannot overlap.'],
  YEAR_IS_ACTIVE: [409, 'The active academic year cannot be deleted.'],
  YEAR_NOT_ACTIVE: [409, 'Only a term of the active academic year can be the current term.'],
  TERM_IS_CURRENT: [409, 'The current term cannot be deleted.'],
  NO_ACTIVE_YEAR: [409, 'Create an academic year and make it active first.'],
  INVALID_TEACHER: [409, 'This user cannot teach. Choose an active teacher.'],
  CLASS_NOT_IN_ACTIVE_YEAR: [409, 'Choose a class of the active academic year.'],
  CLASS_FULL: [409, 'This class is full.'],
  SAME_CLASS: [409, 'The student is already in this class.'],
  STUDENT_NOT_ACTIVE: [409, 'This student is not active.'],
  STUDENT_CODE_TAKEN: [409, 'This student number is already used in this school.'],
  PARENT_PHONE_TAKEN: [409, 'A parent with this phone number is already registered.'],
  PARENT_HAS_CHILDREN: [409, 'Remove the children of this parent first.'],
  ALREADY_LINKED: [409, 'This parent is already linked to this student.'],
  HAS_LOGIN: [409, 'There is already a login for this person.'],
  IMPORT_HAS_ERRORS: [409, 'Correct the errors in the file and check it again.'],
  IMPORT_ALREADY_DONE: [409, 'This file has already been imported.'],
  PROMOTION_SAME_YEAR: [409, 'Make the new academic year active first. Students move from an earlier year into it.'],
  PROMOTION_STUDENT_MOVED: [409, 'Some students were already moved. Open the class again.'],

  PERIOD_OUTSIDE_YEAR: [409, 'The billing period must lie within the academic year.'],
  PERIODS_OVERLAP: [409, 'This overlaps another billing period of the same type.'],
  PERIOD_NOT_IN_ACTIVE_YEAR: [409, 'Choose a billing period of the active academic year.'],
  INVOICE_VOID: [409, 'This invoice is already void.'],
  INVOICE_NOT_VOID: [409, 'This invoice is not void.'],
  PAYMENT_CANCELLED: [409, 'This payment is already cancelled.'],
  IDEMPOTENCY_CONFLICT: [409, 'This form was already used for another payment. Open a new one.'],

  NOT_A_SCHOOL_DAY: [409, 'There is no school on this day.'],
  ATTENDANCE_DAY_CLOSED: [403, 'Only the school administration can change the attendance of an earlier day.'],
  STUDENT_NOT_IN_CLASS: [409, 'Some students are not in this class any more. Open it again.'],
  TEMPLATE_IN_USE: [409, 'Grades were already entered with this template. Create a new one instead.'],
  TEMPLATE_IS_DEFAULT: [409, 'Make another template the default first.'],
  TEMPLATE_LOCKED: [409, 'This subject already has grades this term, so its template cannot change.'],
  TERM_NOT_OPEN: [409, 'Grades can only be entered for the current term, or an earlier one of this year.'],
  GRADES_LOCKED: [409, 'These grades were submitted and can no longer be changed.'],
  GRADES_MISSING: [409, 'Enter grades first.'],
  GRADES_NOT_SUBMITTED: [409, 'These grades have not been submitted.'],
  GRADES_NOT_PUBLISHED: [409, 'These grades are not published.'],

  NO_REPORT_CARD: [404, 'This student has no published grades yet, so there is no report card.'],
  NO_PHONE: [409, 'There is no phone number to write to.'],
  NOTHING_OWED: [409, 'This student owes nothing.'],

  NAME_TAKEN: [409, 'This name is already used.'],
  CODE_TAKEN: [409, 'This code is already used.'],
  RECORD_IN_USE: [409, 'This is in use, so it cannot be deleted.'],
  USERNAME_TAKEN: [409, 'This username is already used in this school.'],
  PHONE_TAKEN: [409, 'This phone number is already used in this school.'],
  SCHOOL_CODE_TAKEN: [409, 'This school code is already used.'],
  ROLE_IN_USE: [409, 'Move the users of this role to another role first.'],
  SYSTEM_ROLE: [409, 'This role cannot be changed or deleted.'],
  BEYOND_OWN_RIGHTS: [403, 'This role or account has rights you do not hold yourself. Ask the Super Admin.'],
  PLATFORM_RIGHTS: [403, 'Platform permissions are for platform roles only, not for the roles of schools.'],
  OWN_ACCOUNT: [409, 'You cannot do this to your own account.'],
};

const fail = (code) => {
  const [status, message] = FAILURES[code];
  return new AppError(status, code, message);
};

const notFound = () => fail('NOT_FOUND');
const forbidden = () => fail('FORBIDDEN');

// Two requests can pass a check together; the unique key then decides.
const UNIQUE_KEYS = [
  [/Users_\w*username/, 'USERNAME_TAKEN'],
  [/Users_\w*phone/, 'PHONE_TAKEN'],
  [/Clients_\w*code/, 'SCHOOL_CODE_TAKEN'],
  [/Students_school_code/, 'STUDENT_CODE_TAKEN'],
  [/Parents_school_phone/, 'PARENT_PHONE_TAKEN'],
  [/ParentStudents_pair/, 'ALREADY_LINKED'],
  [/Subjects_school_code/, 'CODE_TAKEN'],
  [/_name_unique/, 'NAME_TAKEN'],
];

/** Constraint errors of the database as expected failures; others unchanged. */
function translateDatabaseError(err) {
  if (err.name === 'SequelizeForeignKeyConstraintError' && err.parent?.errno === 1451) return fail('RECORD_IN_USE');
  if (err.name !== 'SequelizeUniqueConstraintError') return err;
  const key = `${JSON.stringify(err.fields ?? {})} ${err.parent?.sqlMessage ?? ''}`;
  const known = UNIQUE_KEYS.find(([pattern]) => pattern.test(key));
  return known ? fail(known[1]) : err;
}

module.exports = { AppError, FAILURES, translateDatabaseError, fail, notFound, forbidden };
