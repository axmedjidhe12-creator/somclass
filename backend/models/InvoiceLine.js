const Sequelize = require('sequelize');
const db = require('../database');

// One fee item charged to one student for one period. The amounts are frozen
// when it is made (BR-04); `paid` is the sum of its allocations.
module.exports = db.define(
  'InvoiceLine',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    fee_item_id: { type: Sequelize.INTEGER, allowNull: false },
    billing_period_id: { type: Sequelize.INTEGER, allowNull: false },
    class_id: Sequelize.INTEGER,
    gross: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    discount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    net: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    paid: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    status: { type: Sequelize.ENUM('unpaid', 'partial', 'paid', 'void'), allowNull: false },
    due_date: { type: Sequelize.DATEONLY, allowNull: false },
    void_reason: Sequelize.STRING(255),
    added_by: Sequelize.INTEGER,
  },
  { tableName: 'InvoiceLines' }
);
