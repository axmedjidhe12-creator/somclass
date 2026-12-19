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

  USERNAME_TAKEN: [409, 'This username is already used in this school.'],
  PHONE_TAKEN: [409, 'This phone number is already used in this school.'],
  SCHOOL_CODE_TAKEN: [409, 'This school code is already used.'],
  ROLE_IN_USE: [409, 'Move the users of this role to another role first.'],
  SYSTEM_ROLE: [409, 'Built-in roles cannot be changed or deleted.'],
  OWN_ACCOUNT: [409, 'You cannot do this to your own account.'],
};

const fail = (code) => {
  const [status, message] = FAILURES[code];
  return new AppError(status, code, message);
};

const notFound = () => fail('NOT_FOUND');
const forbidden = () => fail('FORBIDDEN');

module.exports = { AppError, FAILURES, fail, notFound, forbidden };
