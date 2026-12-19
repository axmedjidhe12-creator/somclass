const Sequelize = require('sequelize');
const db = require('../database');

// Subjects belong to the school, not to a year.
module.exports = db.define(
  'Subject',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    code: { type: Sequelize.STRING(20), allowNull: false },
    name: { type: Sequelize.STRING(80), allowNull: false },
    is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'Subjects' }
);
