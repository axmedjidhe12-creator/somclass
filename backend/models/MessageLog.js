const Sequelize = require('sequelize');
const db = require('../database');

// A message somebody opened in WhatsApp: to whom and about what, not the text.
module.exports = db.define(
  'MessageLog',
  {
    id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
    record_client_id: { type: Sequelize.INTEGER, allowNull: false },
    user_id: { type: Sequelize.INTEGER, allowNull: false },
    student_id: Sequelize.INTEGER,
    recipient_name: { type: Sequelize.STRING(150), allowNull: false },
    recipient_phone: { type: Sequelize.STRING(20), allowNull: false },
    template_key: { type: Sequelize.STRING(40), allowNull: false },
    channel: { type: Sequelize.ENUM('wa_link', 'cloud_api'), allowNull: false, defaultValue: 'wa_link' },
    status: { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'opened' },
  },
  { tableName: 'MessageLogs' }
);
