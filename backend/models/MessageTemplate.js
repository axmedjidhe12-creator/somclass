const Sequelize = require('sequelize');
const db = require('../database');

// A message text the school changed. No row: the usual text of that message.
module.exports = db.define(
  'MessageTemplate',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    key: { type: Sequelize.STRING(40), allowNull: false },
    language: { type: Sequelize.ENUM('en', 'so'), allowNull: false },
    body: { type: Sequelize.TEXT, allowNull: false },
  },
  { tableName: 'MessageTemplates' }
);
