const Sequelize = require('sequelize');
const db = require('../database');

// Stored as text so MySQL and MariaDB return the same thing.
const json = (field) => ({
  type: Sequelize.TEXT,
  get() {
    const raw = this.getDataValue(field);
    return raw ? JSON.parse(raw) : null;
  },
  set(value) {
    this.setDataValue(field, value == null ? null : JSON.stringify(value));
  },
});

// Append-only: written by utils/audit.js, and nothing updates or deletes rows.
module.exports = db.define(
  'AuditLog',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    // The school the event belongs to; 1 is the platform.
    record_client_id: Sequelize.INTEGER,
    user_id: Sequelize.INTEGER,
    action: { type: Sequelize.STRING(60), allowNull: false },
    entity: Sequelize.STRING(40),
    entity_id: Sequelize.INTEGER,
    old_value: json('old_value'),
    new_value: json('new_value'),
    ip: Sequelize.STRING(45),
    user_agent: Sequelize.STRING,
  },
  {
    updatedAt: false,
    hooks: Object.fromEntries(
      ['beforeUpdate', 'beforeBulkUpdate', 'beforeDestroy', 'beforeBulkDestroy'].map((hook) => [
        hook,
        () => {
          throw new Error('Audit records are append-only');
        },
      ])
    ),
  }
);
