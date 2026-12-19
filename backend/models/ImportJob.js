const Sequelize = require('sequelize');
const db = require('../database');

// A checked file waiting to be committed. The rows are erased afterwards.
module.exports = db.define(
  'ImportJob',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    type: { type: Sequelize.STRING(20), allowNull: false },
    file_name: { type: Sequelize.STRING, allowNull: false },
    status: { type: Sequelize.ENUM('validated', 'committed', 'failed'), allowNull: false },
    total_rows: { type: Sequelize.INTEGER, allowNull: false },
    error_rows: { type: Sequelize.INTEGER, allowNull: false },
    rows: Sequelize.TEXT('long'),
    added_by: Sequelize.INTEGER,
  },
  { tableName: 'ImportJobs' }
);
