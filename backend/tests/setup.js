// Must be required before any application file.
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.TEST_DB_NAME || 'somclass_test';
process.env.ACCESS_TOKEN_SECRET = 'a'.repeat(64);
process.env.DEFAULT_ADMIN_PASSWORD = 'First-Admin-Pass-1';
process.env.CORS_ORIGIN = 'http://localhost:5180';
// No test sends a real alert, whatever backend/.env says
process.env.ALERT_WEBHOOK_URL = '';
process.env.ALERT_EMAIL_TO = '';
process.env.TWO_FACTOR_REQUIRED = process.env.TEST_TWO_FACTOR || 'false';
// Photos stay on this computer
process.env.R2_ACCOUNT_ID = '';

// These tests wipe the database, so never let them reach a real one.
if (!process.env.DB_NAME.endsWith('_test')) {
  throw new Error(`Refusing to run tests on "${process.env.DB_NAME}": the name must end with _test`);
}

const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../app');
const db = require('../database');
const Client = require('../models/Client');
const User = require('../models/User');
const { migrator } = require('../migrations/runner');
const seedAll = require('../seeds');
const { ROLE_IDS } = require('../seeds/roles');
const { hashPassword } = require('../utils/passwordPolicy');

const ORIGIN = 'http://localhost:5180';
const PASSWORD = 'galab-wanaagsan';
// A real picture, the smallest there is
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function resetDatabase() {
  await migrator.down({ to: 0 });
  await migrator.up();
  await seedAll();
}

// Every request gets its own address, so the limit per address only applies in
// the test that sets one.
let address = 0;
const nextAddress = () => `10.0.${Math.floor(++address / 250)}.${address % 250}`;

const api = (method, path, token) => {
  const agent = request(app);
  const req = agent[method](path)
    .set('Origin', ORIGIN)
    .set('X-Requested-With', 'XMLHttpRequest')
    .set('X-Forwarded-For', nextAddress());
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

const login = (schoolCode, identifier, password = PASSWORD) =>
  api('post', '/api/auth/login').send({ schoolCode, identifier, password });
const platformLogin = (identifier, password = PASSWORD) =>
  api('post', '/api/auth/platform/login').send({ identifier, password });

const cookieNamed = (res, name) => res.headers['set-cookie'].find((cookie) => cookie.startsWith(`${name}=`));
const cookieOf = (res, name = 'somclass_rt') => cookieNamed(res, name).split(';')[0];
const refresh = (cookie) => api('post', '/api/auth/refresh').set('Cookie', cookie);

const tokenFor = async (...args) => {
  const res = await (args.length > 1 ? login(...args) : platformLogin(...args));
  assert.ok(res.body.accessToken, `login failed for ${args}: ${JSON.stringify(res.body)}`);
  return res.body.accessToken;
};

let passwordHash;
const createUser = async (schoolId, username, roleKey, extra = {}) => {
  passwordHash ??= await hashPassword(PASSWORD);
  return User.create({
    first_name: username,
    last_name: 'Test',
    username,
    password: passwordHash,
    role_id: ROLE_IDS[roleKey],
    record_client_id: schoolId,
    ...extra,
  });
};

/** Two schools with the same usernames, as real schools will have. */
async function createSchools() {
  const schools = {};
  for (const code of ['AAA', 'BBB']) {
    const school = await Client.create({ code, full_name: `School ${code}` });
    schools[code] = {
      id: school.id,
      school,
      admin: await createUser(school.id, 'admin', 'school_admin'),
      teacher: await createUser(school.id, 'ahmed', 'teacher', { phone: '+251915000001' }),
    };
  }
  await createUser(Client.PLATFORM_ID, 'root2', 'super_admin');
  return schools;
}

module.exports = {
  app, db, api, login, platformLogin, cookieNamed, cookieOf, refresh, tokenFor,
  resetDatabase, seedAll, createSchools, createUser, ORIGIN, PASSWORD, PNG,
};
