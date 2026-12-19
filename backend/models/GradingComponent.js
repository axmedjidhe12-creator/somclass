const Sequelize = require('sequelize');
const db = require('../database');

// A part of a template, e.g. Final (50). Together they make 100 (BR-09).
module.exports = db.define(
  'GradingComponent',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    template_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(40), allowNull: false },
    max_mark: { type: Sequelize.DECIMAL(5, 2), allowNull: false },
    sequence: { type: Sequelize.TINYINT, allowNull: false },
  },
  { tableName: 'GradingComponents' }
);
