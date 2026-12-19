const Sequelize = require('sequelize');
const db = require('../database');

// The grade sheet of one class-subject in one term (BR-11).
module.exports = db.define(
  'GradeSubmission',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    class_subject_id: { type: Sequelize.INTEGER, allowNull: false },
    term_id: { type: Sequelize.INTEGER, allowNull: false },
    template_id: { type: Sequelize.INTEGER, allowNull: false },
    status: { type: Sequelize.ENUM('draft', 'submitted', 'published'), allowNull: false, defaultValue: 'draft' },
    submitted_by: Sequelize.INTEGER,
    submitted_at: Sequelize.DATE,
    published_by: Sequelize.INTEGER,
    published_at: Sequelize.DATE,
  },
  { tableName: 'GradeSubmissions' }
);
