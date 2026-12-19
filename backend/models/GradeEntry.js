const Sequelize = require('sequelize');
const db = require('../database');

// One score. No row means it was not entered yet, which is not zero.
module.exports = db.define(
  'GradeEntry',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    class_subject_id: { type: Sequelize.INTEGER, allowNull: false },
    term_id: { type: Sequelize.INTEGER, allowNull: false },
    component_id: { type: Sequelize.INTEGER, allowNull: false },
    score: { type: Sequelize.DECIMAL(5, 2), allowNull: false },
    entered_by: { type: Sequelize.INTEGER, allowNull: false },
  },
  { tableName: 'GradeEntries' }
);
