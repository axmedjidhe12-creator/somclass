const Sequelize = require('sequelize');
const db = require('../database');

// The second step at sign-in. Apart from Users, so that no list of users can
// carry it along by accident. Only utils/twoFactor.js reads it.
module.exports = db.define('UserTwoFactor', {
  user_id: { type: Sequelize.INTEGER, primaryKey: true },
  // Encrypted
  secret: { type: Sequelize.STRING, allowNull: false },
  // Null while the user has not yet shown that the app gives the right codes
  confirmed_at: Sequelize.DATE,
  // The 30 seconds of the last code used: each code works once
  last_step: Sequelize.INTEGER,
  // SHA-256 of the codes that are left, as JSON
  recovery_codes: { type: Sequelize.TEXT, allowNull: false, defaultValue: '[]' },
});
