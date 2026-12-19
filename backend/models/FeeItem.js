const Sequelize = require('sequelize');
const db = require('../database');

// Something a school charges for, in one academic year.
module.exports = db.define(
  'FeeItem',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    academic_year_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(80), allowNull: false },
    amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    frequency: { type: Sequelize.ENUM('monthly', 'termly', 'one_time'), allowNull: false },
    priority: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1 },
    is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'FeeItems' }
);
