const { env } = require('./config/env');

process.env.TZ = process.env.TZ || 'Africa/Addis_Ababa';

const http = require('http');
const app = require('./app');
const db = require('./database');
const logger = require('./utils/logger');
const { pendingMigrations } = require('./migrations/runner');

process.on('unhandledRejection', (reason) => {
  logger.error('unhandled rejection', { error: reason?.message ?? String(reason), stack: reason?.stack });
});
process.on('uncaughtException', (err) => {
  logger.error('uncaught exception', { error: err.message, stack: err.stack });
  process.exit(1);
});

async function start() {
  await db.authenticate();

  const pending = await pendingMigrations();
  if (pending.length > 0) {
    throw new Error(`Database is not up to date (${pending.join(', ')}). Run "npm run db:migrate" first.`);
  }

  http.createServer(app).listen(env.PORT, '0.0.0.0', () => {
    logger.info('server started', { port: env.PORT, environment: env.NODE_ENV });
  });
}

start().catch((err) => {
  logger.error('server failed to start', { error: err.message });
  process.exit(1);
});
