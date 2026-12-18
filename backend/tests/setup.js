// Must be required before any application file.
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.TEST_DB_NAME || 'somclass_test';
process.env.ACCESS_TOKEN_SECRET = 'a'.repeat(64);
process.env.REFRESH_TOKEN_SECRET = 'b'.repeat(64);
process.env.DEFAULT_ADMIN_PASSWORD = 'First-Admin-Pass-1';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.ENABLE_ENCRYPTION = 'false';
process.env.SMS_VERIFICATION = 'false';
process.env.EMAIL_AUTH = 'true';

// These tests wipe the database, so never let them reach a real one.
if (!process.env.DB_NAME.endsWith('_test')) {
  throw new Error(`Refusing to run tests on "${process.env.DB_NAME}": the name must end with _test`);
}

const request = require('supertest');
const app = require('../app');
const db = require('../database');
const { migrator } = require('../migrations/runner');
const seedAll = require('../seeds');

const ORIGIN = 'http://localhost:5173';

async function resetDatabase() {
  await migrator.down({ to: 0 });
  await migrator.up();
  await seedAll();
}

const api = (method, path, token) => {
  const req = request(app)[method](path).set('Origin', ORIGIN);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

const login = (username, password) =>
  api('post', '/api/auth/login').send({ userOrEmail: username, password, device: 'test' });

module.exports = { app, db, api, login, resetDatabase, seedAll, ORIGIN };
