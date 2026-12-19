const Sequelize = require('sequelize');
const db = require('../database');

// A class of one academic year, e.g. 8A. grade_level 0 is kindergarten.
module.exports = db.define(
  'Class',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    academic_year_id: { type: Sequelize.INTEGER, allowNull: false },
    grade_level: { type: Sequelize.TINYINT, allowNull: false },
    section: { type: Sequelize.STRING(10), allowNull: false, defaultValue: '' },
    name: { type: Sequelize.STRING(40), allowNull: false },
    capacity: Sequelize.SMALLINT,
    class_teacher_id: Sequelize.INTEGER,
  },
  { tableName: 'Classes' }
);
