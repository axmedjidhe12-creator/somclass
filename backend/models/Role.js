const db = require('../database')
const Sequelize = require('sequelize')

const Role = db.define('Role', {
   id: {
      type: Sequelize.INTEGER,
      primaryKey: true,
      allowNull: false,
      autoIncrement: true,
   },
   role: {
      type: Sequelize.STRING,
      allowNull: false,
      // unique: true,
      defaultValue: '',
   },
   // Stable identifier for system roles (super_admin, teacher...). NULL for
   // custom roles. Code must check this, never the display name or the id.
   key: {
      type: Sequelize.STRING(50),
      allowNull: true,
   },
   plural: {
      type: Sequelize.STRING,
      defaultValue: '',
   },
   color: {
      type: Sequelize.STRING(10),
      defaultValue: '#00000000'
   },
   system: {
      type: Sequelize.BOOLEAN,
      allowNull: true,
      defaultValue: 0
   },
   record_client_id: {
      type: Sequelize.INTEGER,
      allowNull: true,
   },
}, { timestamps: false })
module.exports = Role