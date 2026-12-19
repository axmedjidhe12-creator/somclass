const Sequelize = require('sequelize');
const db = require('../database');

// One row per issued refresh token. Only its SHA-256 is stored. All tokens that
// descend from the same login share a family_id.
module.exports = db.define(
  'RefreshToken',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: Sequelize.INTEGER, allowNull: false },
    token_hash: { type: Sequelize.CHAR(64), allowNull: false },
    family_id: { type: Sequelize.CHAR(36), allowNull: false },
    expires_at: { type: Sequelize.DATE, allowNull: false },
    revoked_at: Sequelize.DATE,
    // Revoked because a newer token replaced it, not by logout.
    rotated: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
    user_agent: Sequelize.STRING,
    ip: Sequelize.STRING(45),
  },
  { updatedAt: false }
);
