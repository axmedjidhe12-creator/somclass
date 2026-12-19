const Sequelize = require('sequelize');
const db = require('../database');

// A school (the specification's `schools`). Client 1 is the SOMclass platform.
const PLATFORM_ID = 1;

const Client = db.define('Client', {
  id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
  // What users type at login. NULL for the platform.
  code: Sequelize.STRING(20),
  full_name: Sequelize.STRING,
  motto: Sequelize.STRING,
  email: Sequelize.STRING,
  phone: Sequelize.STRING,
  address: Sequelize.STRING,
  country_code: { type: Sequelize.STRING(5), allowNull: false, defaultValue: '+251' },
  currency: { type: Sequelize.CHAR(3), allowNull: false, defaultValue: 'ETB' },
  status: { type: Sequelize.ENUM('active', 'suspended'), allowNull: false, defaultValue: 'active' },
  suspended_reason: Sequelize.STRING,
  added_by: Sequelize.INTEGER,
  updated_by: Sequelize.INTEGER,
});

module.exports = Client;
module.exports.PLATFORM_ID = PLATFORM_ID;
