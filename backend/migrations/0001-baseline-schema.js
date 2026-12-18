const fs = require('fs');
const path = require('path');

// Frozen snapshot of the template's core tables. Do not edit it after it has
// been applied anywhere: add a new numbered migration instead.
const statements = fs
  .readFileSync(path.join(__dirname, 'sql', '0001-baseline.sql'), 'utf8')
  .split(/;\r?\n/)
  .map((statement) => statement.trim())
  .filter(Boolean);

const tables = statements.map((statement) => statement.match(/^CREATE TABLE `([^`]+)`/)[1]);

// Users, Roles and Companies reference each other, so foreign key checks are
// off while creating. The setting is per connection, hence the transaction.
const withoutForeignKeyChecks = (db, work) =>
  db.transaction(async (transaction) => {
    const run = (sql) => db.query(sql, { transaction });
    await run('SET FOREIGN_KEY_CHECKS = 0');
    try {
      await work(run);
    } finally {
      await run('SET FOREIGN_KEY_CHECKS = 1');
    }
  });

module.exports = {
  up: (db) =>
    withoutForeignKeyChecks(db, async (run) => {
      for (const statement of statements) await run(statement);
    }),
  down: (db) =>
    withoutForeignKeyChecks(db, async (run) => {
      for (const table of tables) await run(`DROP TABLE IF EXISTS \`${table}\``);
    }),
};
