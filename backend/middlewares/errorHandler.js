const { env } = require('../config/env');
const { translateDatabaseError } = require('../utils/errors');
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
