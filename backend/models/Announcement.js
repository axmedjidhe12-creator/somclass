const Sequelize = require('sequelize');
const db = require('../database');

// A notice on the dashboard of its audience, from published_at to expires_at.
module.exports = db.define(
  'Announcement',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    title: { type: Sequelize.STRING(120), allowNull: false },
    body: { type: Sequelize.TEXT, allowNull: false },
    audience: { type: Sequelize.ENUM('all', 'staff', 'parents', 'students', 'class'), allowNull: false },
    class_id: Sequelize.INTEGER,
    published_at: { type: Sequelize.DATEONLY, allowNull: false },
    expires_at: Sequelize.DATEONLY,
    added_by: { type: Sequelize.INTEGER, allowNull: false },
  },
  { tableName: 'Announcements' }
);
