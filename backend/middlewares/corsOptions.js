const { env } = require('../config/env');

// Pages of other sites cannot read our answers. A program that sends no Origin
// is no browser page: it needs an access token like everyone else.
module.exports = {
  origin: env.CORS_ORIGIN,
  credentials: true,
  optionsSuccessStatus: 200,
};
