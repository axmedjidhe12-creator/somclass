const Sequelize = require('sequelize');
const db = require('../database');

// One student on one day. Written together for the whole class.
module.exports = db.define(
  'AttendanceRecord',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    class_id: { type: Sequelize.INTEGER, allowNull: false },
    date: { type: Sequelize.DATEONLY, allowNull: false },
    status: { type: Sequelize.ENUM('present', 'absent', 'late', 'excused'), allowNull: false },
    note: Sequelize.STRING(255),
    marked_by: { type: Sequelize.INTEGER, allowNull: false },
  },
  { tableName: 'AttendanceRecords' }
);
