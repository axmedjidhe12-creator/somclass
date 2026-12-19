const Sequelize = require('sequelize');
const db = require('../database');

// A subject taught in a class, and who teaches it.
module.exports = db.define(
  'ClassSubject',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    class_id: { type: Sequelize.INTEGER, allowNull: false },
    subject_id: { type: Sequelize.INTEGER, allowNull: false },
    teacher_id: Sequelize.INTEGER,
    // NULL: the school's default template
    grading_template_id: Sequelize.INTEGER,
  },
  { tableName: 'ClassSubjects' }
);
