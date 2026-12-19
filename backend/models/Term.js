const Sequelize = require('sequelize');
const db = require('../database');

// One is current per school, in the active year.
module.exports = db.define(
  'Term',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    academic_year_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(30), allowNull: false },
    sequence: { type: Sequelize.TINYINT, allowNull: false },
    start_date: { type: Sequelize.DATEONLY, allowNull: false },
    end_date: { type: Sequelize.DATEONLY, allowNull: false },
    is_current: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
    published_at: Sequelize.DATE,
  },
  { tableName: 'Terms' }
);
