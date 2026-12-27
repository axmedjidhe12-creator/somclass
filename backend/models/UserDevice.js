const Sequelize = require('sequelize');
const db = require('../database');

// A browser this user has signed in with before. Wrong passwords typed there
// are counted here instead of on the account, so a stranger who only knows a
// username cannot lock its owner out.
module.exports = db.define(
  'UserDevice',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: Sequelize.INTEGER, allowNull: false, unique: 'UserDevices_once_unique' },
    // SHA-256 of the cookie; one browser may have several users
    token_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: 'UserDevices_once_unique' },
    failed_logins: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
    last_failed_login_at: Sequelize.DATE,
    locked_until: Sequelize.DATE,
    last_used_at: { type: Sequelize.DATE, allowNull: false },
  },
  { updatedAt: false }
);
