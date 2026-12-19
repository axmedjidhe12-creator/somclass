const Sequelize = require('sequelize');
const db = require('../database');

// One is active per school (BR-01); the database enforces it.
module.exports = db.define(
  'AcademicYear',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    name: { type: Sequelize.STRING(20), allowNull: false },
    start_date: { type: Sequelize.DATEONLY, allowNull: false },
    end_date: { type: Sequelize.DATEONLY, allowNull: false },
    is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { tableName: 'AcademicYears' }
);
