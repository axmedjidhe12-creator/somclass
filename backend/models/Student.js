const Sequelize = require('sequelize');
const db = require('../database');

// Never deleted once they have fees, grades or attendance; the status changes.
module.exports = db.define(
  'Student',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_code: { type: Sequelize.STRING(30), allowNull: false },
    full_name: { type: Sequelize.STRING(150), allowNull: false },
    gender: { type: Sequelize.ENUM('male', 'female'), allowNull: false },
    date_of_birth: Sequelize.DATEONLY,
    admission_date: { type: Sequelize.DATEONLY, allowNull: false },
    status: {
      type: Sequelize.ENUM('active', 'transferred', 'graduated', 'withdrawn'),
      allowNull: false,
      defaultValue: 'active',
    },
    upload_id: Sequelize.INTEGER,
    // The student's own login, if any
    user_id: Sequelize.INTEGER,
    added_by: Sequelize.INTEGER,
    updated_by: Sequelize.INTEGER,
  },
  { tableName: 'Students' }
);
