const Sequelize = require('sequelize');
const db = require('../database');

// Never changed or deleted, only cancelled (BR-07).
module.exports = db.define(
  'Payment',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    class_id: Sequelize.INTEGER,
    receipt_no: { type: Sequelize.STRING(30), allowNull: false },
    amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    unallocated: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
    balance_after: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    method: { type: Sequelize.ENUM('cash', 'bank', 'mobile_money'), allowNull: false },
    reference: Sequelize.STRING(60),
    paid_on: { type: Sequelize.DATEONLY, allowNull: false },
    note: Sequelize.STRING(255),
    received_by: { type: Sequelize.INTEGER, allowNull: false },
    status: { type: Sequelize.ENUM('valid', 'cancelled'), allowNull: false, defaultValue: 'valid' },
    cancelled_by: Sequelize.INTEGER,
    cancelled_at: Sequelize.DATE,
    cancel_reason: Sequelize.STRING(255),
    idempotency_key: { type: Sequelize.CHAR(36), allowNull: false },
  },
  { tableName: 'Payments' }
);
