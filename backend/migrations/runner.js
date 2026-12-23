const fs = require('fs');
const path = require('path');
const { Umzug, SequelizeStorage } = require('umzug');
const db = require('../database');

// Versioned migrations are the only way to change the schema. Files are
// `NNNN-name.js` next to this one, each exporting `up` and `down`.
// Applied ones are recorded in the SequelizeMeta table.
const files = fs
  .readdirSync(__dirname)
  .filter((file) => /^\d{4}-.+\.js$/.test(file))
  .sort();

const migrator = new Umzug({
  migrations: files.map((file) => ({
    name: file,
    up: ({ context }) => require(path.join(__dirname, file)).up(context),
    down: ({ context }) => require(path.join(__dirname, file)).down(context),
  })),
  context: db,
  storage: new SequelizeStorage({ sequelize: db }),
  logger: undefined,
});

/** Reads only: the server's database user may not create the table umzug asks for. */
async function pendingMigrations() {
  const applied = await db
    .query('SELECT name FROM SequelizeMeta', { type: db.QueryTypes.SELECT })
    .catch((err) => {
      if (err.parent?.code === 'ER_NO_SUCH_TABLE') return [];
      throw err;
    });
  return files.filter((file) => !applied.some(({ name }) => name === file));
}

module.exports = { migrator, pendingMigrations };
