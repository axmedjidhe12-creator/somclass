const { env } = require('../config/env');
const Client = require('../models/Client');
const User = require('../models/User');
const { assertStrongPassword, hashPassword } = require('../utils/passwordPolicy');
const { ROLE_IDS } = require('./roles');

const CONTACT = { email: 'admin@somclass.com', phone: '+251777041477' };

/** Creates the platform tenant and first Super Admin once; never resets them. */
async function seedAdmin() {
  await Client.findOrCreate({
    where: { id: 1 },
    defaults: {
      full_name: 'SOMclass Platform',
      ...CONTACT,
      address: 'Jigjiga, Ethiopia',
    },
  });

  if (await User.findOne({ where: { role_id: ROLE_IDS.super_admin } })) return;

  if (!env.DEFAULT_ADMIN_PASSWORD) throw new Error('Set DEFAULT_ADMIN_PASSWORD in .env before the first seed.');
  assertStrongPassword(env.DEFAULT_ADMIN_PASSWORD, 'super_admin');

  await User.create({
    first_name: 'Super',
    last_name: 'Admin',
    username: 'admin',
    ...CONTACT,
    password: await hashPassword(env.DEFAULT_ADMIN_PASSWORD),
    must_change_password: true,
    active: true,
    role_id: ROLE_IDS.super_admin,
    record_client_id: 1,
  });
}

module.exports = { seedAdmin };
