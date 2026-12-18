const { env } = require('../config/env');

const allowedOrigins = env.CORS_ORIGIN;

const corsOptions = {
  origin: (origin, callback) => {
    // Requests without an Origin are handled by mobileCredentials.
    callback(null, !origin || allowedOrigins.includes(origin));
  },
  credentials: true,
  optionsSuccessStatus: 200,
};

module.exports = { corsOptions, allowedOrigins };
