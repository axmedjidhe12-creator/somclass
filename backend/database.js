const Sequelize = require('sequelize');
const { env } = require('./config/env');

const sequelize = new Sequelize(env.DB_NAME, env.DB_USER, env.DB_PASSWORD, {
  dialect: 'mysql',
  host: env.DB_HOST,
  port: env.DB_PORT,
  logging: false,
  pool: { max: env.DB_POOL_MAX },
  // MySQL's default also locks the gaps between rows, so two requests that only
  // insert next to each other can deadlock.
  isolationLevel: Sequelize.Transaction.ISOLATION_LEVELS.READ_COMMITTED,
  define: { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
});

module.exports = sequelize;
