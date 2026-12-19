const Sequelize = require('sequelize');
const db = require('../database');

// What invoices are made for: a month or a term, as explicit dates (BR-20), so
// Gregorian and Ethiopian months work the same.
module.exports = db.define(
  'BillingPeriod',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    academic_year_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(40), allowNull: false },
    type: { type: Sequelize.ENUM('month', 'term'), allowNull: false },
    start_date: { type: Sequelize.DATEONLY, allowNull: false },
    end_date: { type: Sequelize.DATEONLY, allowNull: false },
    due_date: { type: Sequelize.DATEONLY, allowNull: false },
    term_id: Sequelize.INTEGER,
  },
  { tableName: 'BillingPeriods' }
);
