const Sequelize = require('sequelize');
const db = require('../database');

// Unique by phone within a school (BR-15).
module.exports = db.define(
  'Parent',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    full_name: { type: Sequelize.STRING(150), allowNull: false },
    phone: { type: Sequelize.STRING(20), allowNull: false },
    // The parent's login, if any
    user_id: Sequelize.INTEGER,
  },
  { tableName: 'Parents' }
);
