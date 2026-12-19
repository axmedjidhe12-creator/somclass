const Sequelize = require('sequelize');
const db = require('../database');

// The part of a payment used for one invoice line.
module.exports = db.define(
  'PaymentAllocation',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    payment_id: { type: Sequelize.INTEGER, allowNull: false },
    invoice_line_id: { type: Sequelize.INTEGER, allowNull: false },
    amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    reversed_at: Sequelize.DATE,
  },
  { tableName: 'PaymentAllocations' }
);
