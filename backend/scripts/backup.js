// Usage: node scripts/backup.js [create|check|restore <file> <new database>|photos <file> <folder>]
require('./asAdmin');
const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');
const db = require('../database');
const { alert } = require('../utils/alert');
const { createBackup, newestDatabaseBackup, restoreInto, timeOf, unpackUploads } = require('../utils/backup');

const DAY = 86_400_000;
const quoted = (name) => {
  if (!/^\w{1,64}$/.test(name ?? '')) throw new Error('Give the name of the new database: letters, digits and _ only.');
  return `\`${name}\``;
};
const tablesIn = async (database) =>
  (await db.query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ?', {
    replacements: [database],
    type: db.QueryTypes.SELECT,
  })).map(({ name }) => name);
const create = (database) =>
  db.query(`CREATE DATABASE IF NOT EXISTS ${quoted(database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);

const commands = {
  async create() {
    const { made, offServer } = await createBackup();
    console.log(`Made ${made.join(', ')}`);
    if (!offServer) console.warn('WARNING: this copy is on the same computer. Set BACKUP_S3_* for one outside it.');
    if (env.BACKUP_PING_URL) await fetch(env.BACKUP_PING_URL, { signal: AbortSignal.timeout(10_000) });
  },

  /** Restores the newest backup next to the real database, looks at it and removes it. */
  async check() {
    const file = await newestDatabaseBackup();
    if (Date.now() - timeOf(path.basename(file)) > 2 * DAY) throw new Error(`The newest backup is old: ${path.basename(file)}`);
    const copy = `${env.DB_NAME}_restore_check`;
    await db.query(`DROP DATABASE IF EXISTS ${quoted(copy)}`);
    await create(copy);
    try {
      await restoreInto(copy, file);
      const [live, restored] = [await tablesIn(env.DB_NAME), await tablesIn(copy)];
      const missing = live.filter((table) => !restored.includes(table));
      if (!restored.length || missing.length) throw new Error(`Tables missing in the backup: ${missing.join(', ') || 'all'}`);
      for (const table of ['Clients', 'Users', 'Students', 'Payments']) {
        const [[{ rows }]] = await db.query(`SELECT COUNT(*) AS \`rows\` FROM ${quoted(copy)}.${quoted(table)}`);
        if (!rows && ['Clients', 'Users'].includes(table)) throw new Error(`${table} is empty in the backup`);
        console.log(`${table}: ${rows}`);
      }
    } finally {
      await db.query(`DROP DATABASE ${quoted(copy)}`);
    }
    console.log(`OK: ${path.basename(file)} can be restored`);
  },

  /** Never over a database that has something in it. */
  async restore(file, database) {
    const name = quoted(database);
    if (!fs.existsSync(file)) throw new Error(`No such file: ${file}`);
    if ((await tablesIn(database)).length) throw new Error(`${name} is not empty. Choose a new name.`);
    await create(database);
    await restoreInto(database, file);
    console.log(`Restored into ${database}. Set DB_NAME=${database} in .env and restart the server.`);
  },

  async photos(file, folder) {
    if (!fs.existsSync(file) || !fs.existsSync(folder ?? '')) throw new Error('Give the backup file and an existing folder.');
    await unpackUploads(folder, file);
    console.log(`Photos are in ${path.resolve(folder)}`);
  },
};

(async () => {
  const [command = 'create', ...args] = process.argv.slice(2);
  if (!Object.hasOwn(commands, command)) throw new Error(`Unknown command "${command}". Use ${Object.keys(commands).join(', ')}.`);
  try {
    await commands[command](...args);
  } catch (err) {
    if (['create', 'check'].includes(command)) await alert(`backup ${command} FAILED. Look at the log of the backup.`);
    throw err;
  }
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
