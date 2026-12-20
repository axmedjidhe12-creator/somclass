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
  // Start of every receipt number; the school code when empty
  receipt_prefix: Sequelize.STRING(10),
  // A student admitted after this day of a billing period pays from the next one
  billing_cutoff_day: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 15 },
  // Days without school, 1 (Monday) to 7 (Sunday). An array in code
  weekend_days: {
    type: Sequelize.STRING(13),
    allowNull: false,
    defaultValue: '6,7',
    get() {
      return (this.getDataValue('weekend_days') ?? '').split(',').filter(Boolean).map(Number);
    },
    set(days) {
      this.setDataValue('weekend_days', String(days));
    },
  },
  // Total out of 100 needed to pass a subject
  pass_mark: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 50 },
  // [{ min, label }], highest first. NULL: the usual ones, translated by the app
  grade_bands: {
    type: Sequelize.TEXT,
    get() {
      const value = this.getDataValue('grade_bands');
      return value ? JSON.parse(value) : null;
    },
    set(bands) {
      this.setDataValue('grade_bands', bands ? JSON.stringify(bands) : null);
    },
  },
  // Of report cards, messages to parents and new accounts
  language: { type: Sequelize.ENUM('en', 'so'), allowNull: false, defaultValue: 'so' },
  // How dates are shown; they are stored in the Gregorian one (BR-20)
  calendar: { type: Sequelize.ENUM('gregorian', 'ethiopian'), allowNull: false, defaultValue: 'gregorian' },
  // On report cards
  show_rank: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
  // The logo, in UserUploads
  logo_id: Sequelize.INTEGER,
  added_by: Sequelize.INTEGER,
  updated_by: Sequelize.INTEGER,
});

module.exports = Client;
module.exports.PLATFORM_ID = PLATFORM_ID;
