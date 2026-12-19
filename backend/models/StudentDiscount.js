const Sequelize = require('sequelize');
const db = require('../database');

// Applies to invoices made from start_period on; existing ones stay as they are.
module.exports = db.define(
  'StudentDiscount',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    fee_item_id: Sequelize.INTEGER,
    type: { type: Sequelize.ENUM('percent', 'fixed'), allowNull: false },
    value: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    reason: { type: Sequelize.STRING(255), allowNull: false },
    approved_by: Sequelize.INTEGER,
    start_period_id: { type: Sequelize.INTEGER, allowNull: false },
    end_period_id: Sequelize.INTEGER,
    is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'StudentDiscounts' }
);
