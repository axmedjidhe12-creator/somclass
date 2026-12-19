const Sequelize = require('sequelize');
const db = require('../database');

// Days without school, first and last day included.
module.exports = db.define(
  'Holiday',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(80), allowNull: false },
    start_date: { type: Sequelize.DATEONLY, allowNull: false },
    end_date: { type: Sequelize.DATEONLY, allowNull: false },
  },
  { tableName: 'Holidays' }
);
