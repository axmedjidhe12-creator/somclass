const Sequelize = require('sequelize');
const db = require('../database');

// How a subject is marked. One per school is the default.
module.exports = db.define(
  'GradingTemplate',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(60), allowNull: false },
    is_default: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { tableName: 'GradingTemplates' }
);
