const Sequelize = require('sequelize');
const db = require('../database');

const User = db.define('User', {
  id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
  // Every user belongs to one school; platform staff belong to client 1.
  record_client_id: Sequelize.INTEGER,
  first_name: { type: Sequelize.STRING, defaultValue: '' },
  middle_name: { type: Sequelize.STRING, defaultValue: '' },
  last_name: { type: Sequelize.STRING, defaultValue: '' },
  // Both unique within the school, and both accepted at login.
  username: Sequelize.STRING(60),
  phone: Sequelize.STRING(20),
  email: Sequelize.STRING,
  password: Sequelize.STRING,
  must_change_password: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
  active: { type: Sequelize.BOOLEAN, defaultValue: true },
  language: Sequelize.ENUM('en', 'so'),
  gender: { type: Sequelize.ENUM('Male', 'Female'), defaultValue: 'Male' },
  date_of_birth: Sequelize.DATE,
  about_me: { type: Sequelize.TEXT, defaultValue: '' },
  failed_logins: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
  last_failed_login_at: Sequelize.DATE,
  locked_until: Sequelize.DATE,
  last_login_at: Sequelize.DATE,
});

module.exports = User;
