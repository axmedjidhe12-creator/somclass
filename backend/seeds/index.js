require('../models/associations');
const { seedRoles } = require('./roles');
const { seedPermissions } = require('./permissions');
const { seedAdmin } = require('./admin');

/** Reference data the system needs. Safe to run again after every deploy. */
module.exports = async function seedAll() {
  await seedRoles();
  await seedPermissions();
  await seedAdmin();
};
