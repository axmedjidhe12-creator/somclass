const Sequelize = require('sequelize');
const db = require('../database');

// Which children a parent has. Decides what the parent may see.
module.exports = db.define(
  'ParentStudent',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    parent_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: { type: Sequelize.INTEGER, allowNull: false },
    relationship: {
      type: Sequelize.ENUM('father', 'mother', 'guardian', 'other'),
      allowNull: false,
      defaultValue: 'guardian',
    },
    is_primary: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { tableName: 'ParentStudents' }
);
