const { env } = require('../config/env');
const db = require('../database');
const { pendingMigrations } = require('../migrations/runner');
const seedAll = require('../seeds');

(async () => {
  if ((await pendingMigrations()).length) throw new Error('Run "npm run db:migrate" first.');
  await seedAll();
  console.log(`Seeded ${env.DB_NAME}`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
