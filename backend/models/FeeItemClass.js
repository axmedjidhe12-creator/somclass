const Sequelize = require('sequelize');
const db = require('../database');

// Limits a fee item to some classes. No rows: it applies to all.
module.exports = db.define(
  'FeeItemClass',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    fee_item_id: { type: Sequelize.INTEGER, allowNull: false },
    class_id: { type: Sequelize.INTEGER, allowNull: false },
  },
  { tableName: 'FeeItemClasses' }
);
