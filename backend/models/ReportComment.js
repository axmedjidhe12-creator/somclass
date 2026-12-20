const Sequelize = require('sequelize');
const db = require('../database');

// What the class teacher and the director write on a student's report card.
module.exports = db.define(
  'ReportComment',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    term_id: { type: Sequelize.INTEGER, allowNull: false },
    class_teacher_comment: Sequelize.STRING(500),
    director_comment: Sequelize.STRING(500),
    updated_by: { type: Sequelize.INTEGER, allowNull: false },
  },
  { tableName: 'ReportComments' }
);
