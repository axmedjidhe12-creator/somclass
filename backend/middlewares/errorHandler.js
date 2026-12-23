const { env } = require('../config/env');
const { translateDatabaseError } = require('../utils/errors');
const { alert } = require('../utils/alert');
const logger = require('../utils/logger');

// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their 4 arguments
const errorHandler = (error, req, res, next) => {
  const err = translateDatabaseError(error);
  const status = err.status || err.statusCode || 500;
  const expected = status < 500;

  logger[expected ? 'warn' : 'error']('request failed', {
    requestId: req.id,
    status,
    error: err.message,
    stack: expected ? undefined : err.stack,
  });

  // The message itself can hold personal data, so only the place goes out
  if (!expected) {
    const place = req.originalUrl.split('?')[0].replace(/\d+/g, ':id');
    alert(`error ${status} in ${req.method} ${place}. Search the log for "request failed".`);
  }

  const showMessage = expected || env.NODE_ENV !== 'production';
  res.status(status).json({
    error: true,
    code: err.code || (expected ? 'BAD_REQUEST' : 'SERVER_ERROR'),
    message: showMessage ? err.message : 'Something went wrong',
    details: err.details,
    requestId: req.id,
  });
};

module.exports = errorHandler;
