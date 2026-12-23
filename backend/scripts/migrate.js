// Usage: node scripts/migrate.js [up|down|status]
require('./asAdmin');
const { env } = require('../config/env');
const db = require('../database');
const { migrator } = require('../migrations/runner');

const commands = {
  up: async () => {
    const done = await migrator.up();
    console.log(done.length ? done.map((m) => `applied ${m.name}`).join('\n') : 'Already up to date');
  },
  down: async () => {
    const [last] = await migrator.down();
    console.log(last ? `reverted ${last.name}` : 'Nothing to revert');
  },
  status: async () => {
    (await migrator.executed()).forEach((m) => console.log(`applied  ${m.name}`));
    (await migrator.pending()).forEach((m) => console.log(`pending  ${m.name}`));
  },
};

(async () => {
  const command = process.argv[2] || 'up';
  if (!commands[command]) throw new Error(`Unknown command "${command}". Use up, down or status.`);
  console.log(`Database: ${env.DB_NAME}`);
  await commands[command]();
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
