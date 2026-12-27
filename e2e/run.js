// SOMclass in a real browser, as its users work with it. Run before each release:
//
//   npm test                every test, 1 to 5 (about 15 minutes)
//   npm test -- 3 4         only these
//   npm run pictures        the pictures of the user guide, into frontend/public/guide
//
//   --shots      also a picture of each step, in e2e/output/<test>
//   --no-build   use the web app the previous run built
//   --keep       keep the test database afterwards, to look into it
//
// It makes its own database (DB_NAME of backend/.env + "_e2e"), API (port 4191)
// and web app (port 5190). The database of backend/.env is never touched.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chrome } from "./lib/chrome.js";
import { serve } from "./lib/serve.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BACKEND = join(ROOT, "backend");
const FRONTEND = join(ROOT, "frontend");
const OUTPUT = join(ROOT, "e2e", "output");
const DIST = join(OUTPUT, "web");

// school: what is in the database before the test begins
const TESTS = [
  { id: "1", file: "1-platform.js", about: "schools, staff, roles", school: null },
  { id: "2", file: "2-students.js", about: "years, classes, students, parents", school: null },
  { id: "3", file: "3-fees.js", about: "fees, payments, receipts", school: "school" },
  { id: "4", file: "4-attendance-grades.js", about: "attendance and grades", school: "school" },
  { id: "5", file: "5-reports.js", about: "report cards, messages, export", school: "school" },
  { id: "pictures", file: "pictures.js", about: "pictures of the user guide", school: "demo" },
];

const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
for (const flag of flags) if (!["--shots", "--no-build", "--keep"].includes(flag)) stop(`Unknown option ${flag}`);
const named = args.filter((arg) => !arg.startsWith("--"));
const chosen = named.length
  ? named.map((id) => TESTS.find((test) => test.id === id) ?? stop(`There is no test ${id}: ${TESTS.map((test) => test.id).join(", ")}`))
  : TESTS.filter((test) => test.id !== "pictures");

//#region what is needed
for (const [folder, name] of [[BACKEND, "backend"], [FRONTEND, "frontend"], [join(ROOT, "e2e"), "e2e"]])
  if (!existsSync(join(folder, "node_modules"))) stop(`Run npm install in ${name}/ first.`);
try {
  chrome();
} catch (error) {
  stop(error.message);
}

const backend = createRequire(join(BACKEND, "package.json"));
// Reads backend/.env; tables are made as the admin user, as by npm run db:migrate
backend("./scripts/asAdmin.js");
const mysql = backend("mysql2/promise");

const DATABASE = `${process.env.DB_NAME}_e2e`;
if (!/^\w{1,64}$/.test(DATABASE)) stop(`DB_NAME in backend/.env cannot name a test database: ${DATABASE}`);
const API_PORT = Number(process.env.E2E_API_PORT || 4191);
const WEB_PORT = Number(process.env.E2E_WEB_PORT || 5190);
const API = `http://localhost:${API_PORT}`;
const WEB = `http://localhost:${WEB_PORT}`;

const free = (port) =>
  new Promise((resolve) => {
    const probe = net.createServer().once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true))).listen(port);
  });
for (const port of [API_PORT, WEB_PORT])
  if (!(await free(port))) stop(`Port ${port} is in use. Close what uses it, or set E2E_API_PORT and E2E_WEB_PORT.`);
//#endregion

// A new Super Admin password each run, for the empty database of tests 1 and 2
const ADMIN_PASSWORD = `Test-Admin-${randomBytes(6).toString("hex")}`;
const env = {
  ...process.env,
  NODE_ENV: "development",
  DB_NAME: DATABASE,
  PORT: String(API_PORT),
  CORS_ORIGIN: WEB,
  DEFAULT_ADMIN_PASSWORD: ADMIN_PASSWORD,
  // Tests sign in many times a minute from one computer
  RATE_LIMITING: "false",
  // Test 1 turns it on by hand
  TWO_FACTOR_REQUIRED: "false",
  // Nothing leaves this computer: no alerts, mails, texts or uploads elsewhere
  ALERT_WEBHOOK_URL: "",
  ALERT_EMAIL_TO: "",
  BACKUP_PING_URL: "",
  EMAIL_AUTH: "false",
  SMS_VERIFICATION: "false",
  R2_ACCOUNT_ID: "",
  R2_ACCESS_KEY_ID: "",
  R2_SECRET_ACCESS_KEY: "",
  R2_BUCKET_NAME: "",
  E2E_API: API,
  E2E_WEB: WEB,
  E2E_ADMIN_PASSWORD: ADMIN_PASSWORD,
  E2E_SHOTS: flags.has("--shots") ? "1" : "",
};

const running = new Set();
/** Runs node with these arguments; the output goes to `log`, and to `show` line by line. */
function node(argv, { cwd = BACKEND, log, show, extra = {}, timeout = 0 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, argv, { cwd, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
    running.add(child);
    let out = "";
    let rest = "";
    const take = (chunk) => {
      const text = chunk.toString();
      out += text;
      log?.write(text);
      if (!show) return;
      const lines = (rest + text).split("\n");
      rest = lines.pop();
      for (const line of lines) show(line.replace(/\r$/, ""));
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const timer = timeout && setTimeout(() => {
      take(`\nSTOPPED: still running after ${timeout / 60000} minutes\n`);
      child.kill();
    }, timeout);
    child.on("close", (code) => {
      clearTimeout(timer);
      running.delete(child);
      if (rest && show) show(rest);
      resolve({ code, out });
    });
  });
}

async function must(step, argv, options = {}) {
  const { code, out } = await node(argv, options);
  if (code !== 0) {
    console.error(out.split("\n").slice(-25).join("\n"));
    throw new Error(`${step} failed`);
  }
  return out;
}

async function database(make = true) {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });
  await connection.query(`DROP DATABASE IF EXISTS \`${DATABASE}\``);
  if (make) await connection.query(`CREATE DATABASE \`${DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.end();
}

/** The API of this run, ready when /api/health answers. */
async function startApi(log) {
  const child = spawn(process.execPath, ["server.js"], { cwd: BACKEND, env, stdio: ["ignore", "pipe", "pipe"] });
  running.add(child);
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  const ended = new Promise((resolve) => child.on("close", resolve));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    const answer = await fetch(`http://127.0.0.1:${API_PORT}/api/health`).catch(() => null);
    if (answer?.ok) return async () => {
      child.kill();
      await ended;
      running.delete(child);
    };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  child.kill();
  throw new Error("The API did not start: see api.log");
}

let web;
const cleanUp = async () => {
  for (const child of running) child.kill();
  web?.close();
};
process.on("SIGINT", async () => {
  await cleanUp();
  process.exit(130);
});

const results = [];
try {
  mkdirSync(OUTPUT, { recursive: true });
  if (flags.has("--no-build") && existsSync(join(DIST, "index.html"))) {
    console.log("== web app: the build of the previous run");
  } else {
    console.log("== web app: building");
    await must("The build", [join(FRONTEND, "node_modules", "vite", "bin", "vite.js"), "build", "--outDir", DIST, "--emptyOutDir"], {
      cwd: FRONTEND,
      extra: { VITE_API_URL: API },
    });
  }
  web = await serve({ root: ROOT, dist: DIST, port: WEB_PORT, api: API });

  for (const test of chosen) {
    const began = Date.now();
    const out = join(OUTPUT, test.id);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const log = createWriteStream(join(out, "log.txt"));
    const apiLog = createWriteStream(join(out, "api.log"));
    console.log(`== ${test.id}: ${test.about}`);
    const extra = { E2E_OUT: out };
    let stopApi;
    try {
      await database();
      await must("Migrations", [join(BACKEND, "scripts", "migrate.js"), "up"], { log: apiLog });
      await must("The first data", [join(BACKEND, "scripts", "seed.js")], { log: apiLog });
      if (test.school === "school") await must("The test school", [join(ROOT, "e2e", "fixtures", "school.js")], { log: apiLog });
      if (test.school === "demo") {
        const printed = await must("The demo school", [join(BACKEND, "scripts", "demo.js")]);
        extra.E2E_PASSWORD = /Password\s+(\S+)/.exec(printed)?.[1];
      }
      stopApi = await startApi(apiLog);
      let passed = 0;
      const { code } = await node([join(ROOT, "e2e", "tests", test.file)], {
        cwd: join(ROOT, "e2e"),
        log,
        extra,
        timeout: 15 * 60_000,
        // Each check that passed is in log.txt; here only what went wrong, and the end
        show: (line) => {
          if (line.startsWith("ok ")) passed++;
          else if (line && !line.startsWith("note ")) console.log(`   ${line}`);
        },
      });
      results.push({ test, ok: code === 0, passed, minutes: (Date.now() - began) / 60000 });
    } catch (error) {
      console.log(`   ${error.message}`);
      results.push({ test, ok: false, passed: 0, minutes: (Date.now() - began) / 60000 });
    } finally {
      await stopApi?.();
      log.end();
      apiLog.end();
    }
  }
} finally {
  await cleanUp();
  if (!flags.has("--keep")) await database(false).catch((error) => console.log(`The test database stays: ${error.message}`));
}

console.log("\n== result");
for (const { test, ok, passed, minutes } of results)
  console.log(`${ok ? "ok  " : "FAIL"} ${test.id.padEnd(9)} ${test.about.padEnd(36)} ${String(passed).padStart(3)} checks  ${minutes.toFixed(1)} min`);
const failed = results.filter((result) => !result.ok).length;
console.log(failed ? `\n${failed} of ${results.length} failed: see e2e/output/<test>/log.txt and the stopped-*.png there.` : "\nAll passed.");
process.exit(failed ? 1 : 0);
