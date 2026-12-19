const Sequelize = require('sequelize');
const db = require('../database');

// A student's place in a class. A class change closes one row and opens another,
// so the history stays; only one per year can be active (BR-21).
module.exports = db.define(
  'Enrollment',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    class_id: { type: Sequelize.INTEGER, allowNull: false },
    academic_year_id: { type: Sequelize.INTEGER, allowNull: false },
    status: {
      type: Sequelize.ENUM('active', 'promoted', 'retained', 'left'),
      allowNull: false,
      defaultValue: 'active',
    },
    start_date: { type: Sequelize.DATEONLY, allowNull: false },
    end_date: Sequelize.DATEONLY,
  },
  { tableName: 'Enrollments' }
);
