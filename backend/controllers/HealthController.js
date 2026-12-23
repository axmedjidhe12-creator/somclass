const express = require('express');
const fs = require('fs');
const path = require('path');
const { rateLimit } = require('express-rate-limit');
const db = require('../database');
const { alert } = require('../utils/alert');
const logger = require('../utils/logger');

const RELEASE_FILE = path.join(__dirname, '..', '..', 'RELEASE');
const release = fs.existsSync(RELEASE_FILE) ? fs.readFileSync(RELEASE_FILE, 'utf8').trim() : 'development';

/** For the uptime monitor: 200 only when the database answers too. */
async function health(req, res) {
  let timer;
  const late = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('database timeout')), 3000);
  });
  try {
    await Promise.race([db.query('SELECT 1'), late]);
    return res.json({ status: 'ok', release });
  } catch {
    return res.status(503).json({ status: 'database unavailable', release });
  } finally {
    clearTimeout(timer);
  }
}

const text = (value, length) => (typeof value === 'string' ? value.slice(0, length) : undefined);

/** Crashes of the web app. Open to everyone, because the sign-in page can crash too. */
const clientErrors = express.Router();
clientErrors.post('/', rateLimit({ windowMs: 60_000, limit: 10, legacyHeaders: false }), (req, res) => {
  const { message, stack, path: page } = req.body ?? {};
  logger.error('web app crashed', {
    requestId: req.id,
    error: text(message, 300),
    stack: text(stack, 2000),
    page: text(page, 200)?.split('?')[0],
  });
  alert('the web app crashed for a user. Search the log for "web app crashed".');
  return res.status(204).end();
});

module.exports = { health, clientErrors };
