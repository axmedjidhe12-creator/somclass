const { rateLimit } = require('express-rate-limit');
const { fail } = require('../utils/errors');

/**
 * 10 failures per minute and IP address. Only failures count: a whole school
 * often shares one address, and normal use must never block it.
 */
const limitFailures = () =>
  rateLimit({
    windowMs: 60_000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => next(fail('RATE_LIMITED')),
  });

/**
 * Cookie-authenticated routes need a header that a foreign page cannot send
 * without passing CORS.
 */
const requireCsrfHeader = (req, res, next) => {
  if (req.get('x-requested-with') !== 'XMLHttpRequest') throw fail('FORBIDDEN');
  next();
};

module.exports = { limitFailures, requireCsrfHeader };
