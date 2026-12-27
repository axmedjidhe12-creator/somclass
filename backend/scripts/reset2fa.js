// For a Super Admin who lost both the phone and the recovery codes. Whoever can
// run this on the server has the database anyway.
//
//   npm run 2fa:reset -- admin
//
// The account signs in with its password alone after this, and in production
// must set up the second step again before it can do anything.
const db = require('../database');
require('../models/associations');
const AuditLog = require('../models/AuditLog');
const Client = require('../models/Client');
const User = require('../models/User');
const { revokeUserSessions } = require('../utils/sessionHelpers');
const { turnOff } = require('../utils/twoFactor');

(async () => {
  const [username] = process.argv.slice(2);
  if (!username) throw new Error('Give the username: npm run 2fa:reset -- admin');
  const user = await User.findOne({ where: { record_client_id: Client.PLATFORM_ID, username } });
  if (!user) throw new Error(`There is no platform account "${username}".`);
  if (!(await turnOff(user.id))) {
    console.log(`"${username}" has no second step. Nothing was changed.`);
    return;
  }
  await revokeUserSessions(user.id);
  await AuditLog.create({
    record_client_id: Client.PLATFORM_ID,
    user_id: null,
    action: 'auth.two_factor.off',
    entity: 'user',
    entity_id: user.id,
    new_value: { by: 'npm run 2fa:reset' },
  });
  console.log(`The second step of "${username}" is off, and it is signed out everywhere.`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
