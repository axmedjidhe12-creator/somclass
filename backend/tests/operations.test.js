const { app, db, api, resetDatabase, createSchools, tokenFor, ORIGIN } = require('./setup');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFile, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { promisify } = require('node:util');
const request = require('supertest');
const sharp = require('sharp');
const { env, parseEnv } = require('../config/env');
const { pendingMigrations } = require('../migrations/runner');
const { expired, mysqlProgram } = require('../utils/backup');

const ROOT = path.join(__dirname, '..');
const KEY = 'ab'.repeat(32);
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'somclass-test-'));
const script = (file, args, extra) =>
  promisify(execFile)(process.execPath, [path.join(ROOT, 'scripts', file), ...args], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', BACKUP_KEY: KEY, ...extra },
  });
const hasMysql = ['mysqldump', 'mysql'].every(
  (program) => spawnSync(mysqlProgram(program), ['--version']).status === 0
);

let schools;
before(async () => {
  await resetDatabase();
  schools = await createSchools();
});
after(async () => {
  fs.rmSync(folder, { recursive: true, force: true });
  await db.close();
});

test('the health check needs no login and fails without a database', async (t) => {
  const healthy = await request(app).get('/api/health');
  assert.deepEqual([healthy.status, healthy.body.status], [200, 'ok']);
  t.mock.method(db, 'query', async () => {
    throw new Error('secret detail');
  });
  const broken = await request(app).get('/api/health');
  assert.equal(broken.status, 503);
  assert.ok(!JSON.stringify(broken.body).includes('secret'));
});

test('a crash of the web app is taken from anyone, whatever it contains', async () => {
  for (const body of [{ message: 'x'.repeat(5000), stack: 5, path: '/a?token=1' }, {}, []]) {
    assert.equal((await api('post', '/api/client-errors').send(body)).status, 204);
  }
  const from = () => api('post', '/api/client-errors').set('X-Forwarded-For', '10.98.0.1').send({});
  for (let i = 0; i < 10; i++) await from();
  assert.equal((await from()).status, 429);
});

test('production refuses unsafe settings', () => {
  const good = {
    NODE_ENV: 'production', DB_NAME: 'somclass_prod', DB_USER: 'app', DB_PASSWORD: 'x', RATE_LIMITING: 'true', TWO_FACTOR_REQUIRED: 'true',
    ACCESS_TOKEN_SECRET: 'a'.repeat(64), CORS_ORIGIN: 'https://somclass.com', DB_ADMIN_USER: '', BACKUP_KEY: '',
  };
  assert.equal(parseEnv(good).BACKUP_KEY, undefined);
  const bad = { DB_USER: 'root', RATE_LIMITING: 'false', TWO_FACTOR_REQUIRED: 'false', CORS_ORIGIN: 'http://somclass.com', BACKUP_KEY: 'short', BACKUP_S3_BUCKET: 'only-a-name' };
  for (const [key, value] of Object.entries(bad)) assert.throws(() => parseEnv({ ...good, [key]: value }), /Invalid environment/, key);
});

test('photos are drawn again: smaller, and without the place they were taken', async () => {
  const photo = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#0f766e' } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitude: '9/1 21/1 0/1' } })
    .toBuffer();
  assert.ok((await sharp(photo).metadata()).exif);
  const token = await tokenFor('AAA', 'admin');
  const { body } = await api('put', '/api/users/profile', token).attach('file', photo, 'me.jpg');
  const stored = path.join(ROOT, 'files', new URL(body.user.img_url).pathname);
  const { width, format, exif } = await sharp(fs.readFileSync(stored)).metadata();
  assert.deepEqual([width, format, exif], [800, 'webp', undefined]);
  fs.rmSync(stored);
});

//#region backups
test('old backups go, but never the newest ones', () => {
  const name = (day, kind = 'database') => `somclass-${kind}-202601${String(day).padStart(2, '0')}T020000Z.enc`;
  const names = [...Array.from({ length: 20 }, (_, i) => name(i + 1)), name(1, 'uploads')];
  const now = Date.parse('2026-01-21T02:00:00Z');
  assert.deepEqual(expired(names, 15, now), [1, 2, 3, 4, 5].map((day) => name(day)));
  // The clock jumps ahead
  assert.equal(expired(names, 15, now + 1e12).length, 13);
});

test('a backup is unreadable without its key, and a damaged one is noticed', async () => {
  const run = (code, key = KEY) =>
    promisify(execFile)(process.execPath, ['-e', code, folder], { cwd: ROOT, env: { ...process.env, BACKUP_KEY: key } });
  const read = `const{decryptTo}=require('./utils/backup');const s=new(require('stream').PassThrough)();s.pipe(process.stdout);
    decryptTo(process.argv[1]+'/a.enc',s).catch((e)=>{console.error(e.message);process.exitCode=1})`;
  await run(`const{encryptTo}=require('./utils/backup');encryptTo(process.argv[1]+'/a.enc',require('stream').Readable.from(['Magaca ','ardayga']))`);
  assert.equal((await run(read)).stdout, 'Magaca ardayga');
  const file = path.join(folder, 'a.enc');
  const content = fs.readFileSync(file);
  assert.ok(!content.includes('Magaca'));
  await assert.rejects(run(read, 'cd'.repeat(32)));
  content[content.length - 20] ^= 1;
  fs.writeFileSync(file, content);
  await assert.rejects(run(read));
  fs.writeFileSync(file, 'short');
  await assert.rejects(run(read), /not a SOMclass backup/);
});

/** As much of an S3 bucket as backups need. */
async function bucket() {
  const files = new Map();
  const server = http.createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://x');
    const key = decodeURIComponent(pathname.split('/').slice(2).join('/'));
    const body = Buffer.concat(await Readable.from(req).toArray());
    if (req.method === 'PUT') files.set(key, body);
    if (req.method === 'DELETE') files.delete(key);
    if (req.method !== 'GET') return res.writeHead(req.method === 'DELETE' ? 204 : 200).end();
    if (!searchParams.has('list-type')) return res.end(files.get(key));
    const rows = [...files.keys()].map((name) => `<Contents><Key>${name}</Key></Contents>`).join('');
    return res.end(`<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated>${rows}</ListBucketResult>`);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { files, server, url: `http://127.0.0.1:${server.address().port}` };
}

test('backup, check and restore, with the copy outside the server', { skip: hasMysql ? false : 'no mysqldump: set MYSQL_BIN' }, async (t) => {
  const { files, server, url } = await bucket();
  const restored = 'somclass_restored_test';
  const made = [];
  t.after(async () => {
    server.close();
    await db.query(`DROP DATABASE IF EXISTS ${restored}`);
    made.forEach((name) => fs.rmSync(path.join(ROOT, 'files', 'backups', name), { force: true }));
  });
  const outside = {
    BACKUP_S3_ENDPOINT: url, BACKUP_S3_BUCKET: 'copies', BACKUP_S3_ACCESS_KEY_ID: 'id', BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
  };
  const old = 'somclass-database-20200101T000000Z.enc';
  for (let day = 1; day <= 7; day++) files.set(`somclass-database-2020010${day}T000000Z.enc`, Buffer.alloc(1));
  files.set('someone-elses-file', Buffer.alloc(1));
  await db.query('UPDATE Clients SET motto = ? WHERE id = ?', { replacements: ["Aqoon 'iyo' \\ iftiin 🎓", schools.AAA.id] });

  await script('backup.js', ['create'], outside);
  made.push(...[...files.keys()].filter((name) => !name.includes('2020') && name.startsWith('somclass-')));
  assert.ok(made.some((name) => name.includes('database')));
  assert.ok(!files.has(old) && files.has('someone-elses-file'));

  // Only the copy outside is left, as after losing the server
  made.forEach((name) => fs.rmSync(path.join(ROOT, 'files', 'backups', name)));
  const { stdout } = await script('backup.js', ['check'], outside);
  assert.match(stdout, /Clients: 3[\s\S]*OK: .*can be restored/);

  const file = path.join(ROOT, 'files', 'backups', made.find((name) => name.includes('database')));
  await assert.rejects(script('backup.js', ['restore', file, env.DB_NAME]), /is not empty/);
  await assert.rejects(script('backup.js', ['restore', file, 'x; DROP']), /Give the name/);
  await script('backup.js', ['restore', file, restored]);
  const [[school]] = await db.query(`SELECT motto FROM ${restored}.Clients WHERE code = 'AAA'`);
  assert.equal(school.motto, "Aqoon 'iyo' \\ iftiin 🎓");
});
//#endregion

test('the server runs as a database user that cannot change tables', async (t) => {
  const user = "'somclass_rows'@'%'";
  const drop = () => db.query(`DROP USER IF EXISTS ${user}`);
  await drop();
  t.after(drop);
  await db.query(`CREATE USER ${user} IDENTIFIED BY 'Rows-only-1'`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON \`${env.DB_NAME}\`.* TO ${user}`);
  const limited = { DB_USER: 'somclass_rows', DB_PASSWORD: 'Rows-only-1', DB_ADMIN_USER: '' };

  const code = `const{pendingMigrations}=require('./migrations/runner');const db=require('./database');
    (async()=>{console.log((await pendingMigrations()).length);await db.query('DROP TABLE Users').catch((e)=>console.log(e.parent.code));await db.close()})()`;
  const { stdout } = await promisify(execFile)(process.execPath, ['-e', code], { cwd: ROOT, env: { ...process.env, ...limited } });
  assert.deepEqual(stdout.trim().split(/\s+/), ['0', 'ER_TABLEACCESS_DENIED_ERROR']);
  await assert.rejects(script('migrate.js', ['down'], limited), /denied/);
  assert.deepEqual(await pendingMigrations(), []);
});

let demoPassword;
test('the demo school has something on every page, and is made once', async () => {
  const { stdout } = await script('demo.js', []);
  const [, password] = /password\s+(\S+)/i.exec(stdout);
  demoPassword = password;
  const admin = (await api('post', '/api/auth/login').send({ schoolCode: 'DEMO', identifier: 'maamule', password })).body.accessToken;
  const overview = (await api('get', '/api/dashboard/overview', admin)).body;
  assert.ok(overview.stats.students >= 30 && overview.fees.top_overdue.length, JSON.stringify(overview));
  const teacher = (await api('post', '/api/auth/login').send({ schoolCode: 'DEMO', identifier: 'macallin', password })).body.accessToken;
  const today = (await api('get', '/api/dashboard/overview', teacher)).body;
  assert.ok(today.grades_missing > 0, JSON.stringify(today));
  await assert.rejects(script('demo.js', []), /already/);
  // Nothing of it reaches another school
  const { body } = await request(app).get('/api/students').set('Origin', ORIGIN).set('Authorization', `Bearer ${await tokenFor('AAA', 'admin')}`);
  assert.equal(body.meta.total, 0);
});

test('the check after a release pays into the demo school and cancels it at once', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const { stdout } = await script('smoke.js', [url], { SMOKE_PASSWORD: demoPassword });
    assert.match(stdout, /ok {2}record a payment[\s\S]*ok {2}cancel it again[\s\S]*The release works/);
    const admin = (await api('post', '/api/auth/login').send({ schoolCode: 'DEMO', identifier: 'maamule', password: demoPassword })).body.accessToken;
    const cancelled = (await api('get', '/api/fees/payments?status=cancelled', admin)).body.data;
    assert.deepEqual(cancelled.map((payment) => payment.amount), ['1.00']);

    await assert.rejects(script('smoke.js', [url], { SMOKE_PASSWORD: 'not-the-password' }), /NOT WORKING: POST \/auth\/login: 401/);
    const unset = await script('smoke.js', [url], { SMOKE_PASSWORD: '' });
    assert.match(unset.stdout, /only \/api\/health was checked/);
  } finally {
    server.close();
  }
});
