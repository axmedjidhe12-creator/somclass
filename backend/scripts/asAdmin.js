// Required first by scripts that create tables or databases. The server itself
// runs as a user that can only read and write rows (SEC-20).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

if (process.env.DB_ADMIN_USER) {
  process.env.DB_USER = process.env.DB_ADMIN_USER;
  process.env.DB_PASSWORD = process.env.DB_ADMIN_PASSWORD ?? '';
}
