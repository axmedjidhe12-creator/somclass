/** An expected failure: its message is safe to show to the user. */
class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

const notFound = (message = 'Not found') => new AppError(404, 'NOT_FOUND', message);
const forbidden = (message = 'You are not authorized!') => new AppError(403, 'FORBIDDEN', message);
const invalid = (message) => new AppError(400, 'VALIDATION_ERROR', message);

module.exports = { AppError, notFound, forbidden, invalid };
