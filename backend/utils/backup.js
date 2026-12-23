const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  paginateListObjectsV2,
} = require('@aws-sdk/client-s3');
const { env } = require('../config/env');

const DAY = 86_400_000;
const FOLDER = path.join(__dirname, '..', 'files', 'backups');
const UPLOADS = path.join(__dirname, '..', 'files', 'uploads');
const PATTERN = /^somclass-(?<kind>database|uploads)-(?<at>\d{8}T\d{6}Z)\.enc$/;
// Whatever the clock says, this many of each kind stay
const ALWAYS_KEEP = 7;

const kindOf = (name) => PATTERN.exec(name)?.groups.kind;
const timeOf = (name) =>
  Date.parse(PATTERN.exec(name).groups.at.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, '$1-$2-$3T$4:$5:$6Z'));

//#region encryption: "SOMB1", 12 bytes iv, gzip in AES-256-GCM, 16 bytes tag
const MAGIC = Buffer.from('SOMB1');
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEAD_BYTES = MAGIC.length + IV_BYTES;

function encryptionKey() {
  if (!env.BACKUP_KEY) throw new Error('Set BACKUP_KEY in .env (see .env.example).');
  return Buffer.from(env.BACKUP_KEY, 'hex');
}

async function encryptTo(file, source) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  await pipeline(
    source,
    zlib.createGzip(),
    cipher,
    async function* (parts) {
      yield Buffer.concat([MAGIC, iv]);
      yield* parts;
      yield cipher.getAuthTag();
    },
    fs.createWriteStream(file, { mode: 0o600 })
  );
}

async function decryptTo(file, target) {
  const handle = await fs.promises.open(file);
  const { size } = await handle.stat();
  const head = Buffer.alloc(HEAD_BYTES);
  const tag = Buffer.alloc(TAG_BYTES);
  await handle.read(head, 0, HEAD_BYTES, 0);
  await handle.read(tag, 0, TAG_BYTES, Math.max(size - TAG_BYTES, 0));
  await handle.close();
  if (size <= HEAD_BYTES + TAG_BYTES || !head.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error(`${path.basename(file)} is not a SOMclass backup`);
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), head.subarray(MAGIC.length));
  decipher.setAuthTag(tag);
  await pipeline(
    fs.createReadStream(file, { start: HEAD_BYTES, end: size - TAG_BYTES - 1 }),
    decipher,
    zlib.createGunzip(),
    target
  );
}
//#endregion

//#region programs
/** Runs a program; `stream` gets the process to read from or write to. */
async function run(command, args, stream) {
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
  let complaint = '';
  child.stderr.on('data', (data) => (complaint = (complaint + data).slice(-2000)));
  const ended = new Promise((resolve, reject) => {
    child.on('error', (err) => reject(new Error(`${path.basename(command)} did not start: ${err.code}`)));
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`${path.basename(command)} failed: ${complaint.trim()}`))
    );
  });
  // The reason the program gives says more than the broken stream that follows
  const [program, streamed] = await Promise.allSettled([ended, stream(child)]);
  if (program.status === 'rejected') throw program.reason;
  if (streamed.status === 'rejected') throw streamed.reason;
}

const mysqlProgram = (name) =>
  path.join(env.MYSQL_BIN ?? '', process.platform === 'win32' ? `${name}.exe` : name);

/** Runs a MySQL program. The password goes through a private file, never the command line. */
async function runMysql(program, args, stream) {
  const folder = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'somclass-'));
  const options = path.join(folder, 'client.cnf');
  const quoted = (value) => `"${String(value).replace(/["\\]/g, '\\$&')}"`;
  try {
    await fs.promises.writeFile(
      options,
      `[client]\nhost=${quoted(env.DB_HOST)}\nport=${env.DB_PORT}\nuser=${quoted(env.DB_USER)}\npassword=${quoted(env.DB_PASSWORD)}\n`,
      { mode: 0o600 }
    );
    await run(mysqlProgram(program), [`--defaults-extra-file=${options}`, ...args], stream);
  } finally {
    await fs.promises.rm(folder, { recursive: true, force: true });
  }
}
//#endregion

//#region the copy outside this server
let client;
const bucket = () => {
  if (!env.BACKUP_S3_BUCKET) return null;
  client ??= new S3Client({
    region: 'auto',
    endpoint: env.BACKUP_S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID, secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY },
    // Cloudflare R2 does not know the newer checksums
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return { client, Bucket: env.BACKUP_S3_BUCKET };
};

async function listRemote() {
  const { client: s3, Bucket } = bucket();
  const names = [];
  for await (const page of paginateListObjectsV2({ client: s3 }, { Bucket, Prefix: 'somclass-' })) {
    names.push(...(page.Contents ?? []).map(({ Key }) => Key));
  }
  return names.filter(kindOf).sort();
}

async function upload(name) {
  const { client: s3, Bucket } = bucket();
  const file = path.join(FOLDER, name);
  const { size } = await fs.promises.stat(file);
  await s3.send(new PutObjectCommand({ Bucket, Key: name, Body: fs.createReadStream(file), ContentLength: size }));
}

async function download(name) {
  const { client: s3, Bucket } = bucket();
  const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key: name }));
  await fs.promises.mkdir(FOLDER, { recursive: true });
  await pipeline(Body, fs.createWriteStream(path.join(FOLDER, name), { mode: 0o600 }));
}
//#endregion

const listLocal = async () =>
  (await fs.promises.readdir(FOLDER).catch(() => [])).filter(kindOf).sort();

/** Names that are older than `days`, leaving the newest of each kind alone. */
const expired = (names, days, now = Date.now()) =>
  ['database', 'uploads'].flatMap((kind) =>
    names
      .filter((name) => kindOf(name) === kind)
      .sort()
      .slice(0, -ALWAYS_KEEP)
      .filter((name) => now - timeOf(name) > days * DAY)
  );

/** Makes today's backup, copies it off this server and removes old ones. */
async function createBackup() {
  encryptionKey();
  await fs.promises.mkdir(FOLDER, { recursive: true });
  const at = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const made = [];
  const make = async (kind, runner, program, args) => {
    const name = `somclass-${kind}-${at}.enc`;
    const partial = path.join(FOLDER, `${name}.partial`);
    try {
      await runner(program, args, (child) => encryptTo(partial, child.stdout));
      await fs.promises.rename(partial, path.join(FOLDER, name));
    } finally {
      await fs.promises.rm(partial, { force: true });
    }
    made.push(name);
  };

  await make('database', runMysql, 'mysqldump', [
    '--single-transaction',
    '--quick',
    '--no-tablespaces',
    '--default-character-set=utf8mb4',
    env.DB_NAME,
  ]);
  // Photos that live on this server; with R2 they are already elsewhere
  if (fs.existsSync(path.join(UPLOADS, 'users'))) {
    await make('uploads', run, 'tar', ['-cf', '-', '-C', UPLOADS, 'users']);
  }

  const offServer = Boolean(bucket());
  if (offServer) {
    for (const name of made) await upload(name);
    const { client: s3, Bucket } = bucket();
    for (const Key of expired(await listRemote(), env.BACKUP_KEEP_DAYS)) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key }));
    }
  }
  for (const name of expired(await listLocal(), offServer ? ALWAYS_KEEP : env.BACKUP_KEEP_DAYS)) {
    await fs.promises.rm(path.join(FOLDER, name));
  }
  return { made, offServer };
}

/** The newest database backup, taken from outside the server when there is one. */
async function newestDatabaseBackup() {
  const names = (bucket() ? await listRemote() : await listLocal()).filter((name) => kindOf(name) === 'database');
  const name = names.at(-1);
  if (!name) throw new Error('There is no backup yet.');
  if (bucket()) await download(name);
  return path.join(FOLDER, name);
}

const restoreInto = (database, file) =>
  runMysql('mysql', ['--default-character-set=utf8mb4', database], (child) => decryptTo(file, child.stdin));

const unpackUploads = (folder, file) =>
  run('tar', ['-xf', '-', '-C', folder], (child) => decryptTo(file, child.stdin));

module.exports = {
  FOLDER,
  kindOf,
  timeOf,
  expired,
  mysqlProgram,
  encryptTo,
  decryptTo,
  createBackup,
  newestDatabaseBackup,
  restoreInto,
  unpackUploads,
};
