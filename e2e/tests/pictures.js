// The pictures of the user guide, in both languages, from the demo school
// (backend/scripts/demo.js). They replace frontend/public/guide/so and en.
// See docs/frontend.md, "Pictures of the guide".
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { API, ROOT, WEB, filePath, settle, start } from "../lib/browser.js";

// The browser's own language must not decide: each page is told its language
const { ok, person, extend, stopped, finish } = await start({ args: ["--lang=en-GB"] });
// The demo school prints one password for all its accounts
const PASS = process.env.E2E_PASSWORD;
const PUB = join(ROOT, "frontend", "public", "guide");

const call = async (method, path, body, token) => {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", Origin: WEB, "X-Requested-With": "XMLHttpRequest", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${await res.text()}`);
  return res.json();
};
// The demo school rests on Friday, and the pictures need a school day. On a Friday
// it rests on Thursday while they are taken; the picture of its settings shows Friday.
const FRIDAY = 5;
const restsToday = new Date().getDay() === FRIDAY;
const token = restsToday && (await call("POST", "/api/auth/login", { schoolCode: "DEMO", identifier: "maamule", password: PASS })).accessToken;
const restOn = async (day) => {
  if (restsToday) await call("PATCH", "/api/school", { weekend_days: [day] }, token);
};

try {
  const lang = { so: "Soomaali", en: "English" };
  for (const L of ["so", "en"]) {
    await restOn(4);
    mkdirSync(join(PUB, L), { recursive: true });
    const open = async (username, width, height, scale = 1) => {
      const page = extend(await person(width, height));
      await page.setViewport({ width, height, deviceScaleFactor: scale });
      await page.evaluateOnNewDocument((l) => { if (!sessionStorage.seen) { sessionStorage.seen = 1; localStorage.setItem("somclass_language", l); localStorage.setItem("theme", "light"); } }, L);
      page.quiet = async () => {
        await page.waitForFunction(() => !document.querySelector("[data-sonner-toast], [data-slot=skeleton], main svg[role=status]"));
        await page.evaluate(() => document.activeElement?.blur()); await page.mouse.move(1, 1);
        await settle(300);
      };
      page.snap = async (name) => { await page.quiet(); await page.screenshot({ path: join(PUB, L, `${name}.webp`), type: "webp", quality: 82 }); };
      page.visit = async (path) => { await page.goto(WEB + path, { waitUntil: "networkidle2" }); await page.waitForSelector("h1"); };
      if (username) {
        await page.go("/auth/login"); await page.fill("schoolCode", "DEMO"); await page.fill("identifier", username); await page.fill("password", PASS);
        await page.press(L === "so" ? "Soo gal" : "Sign in");
        await page.waitForFunction(() => location.pathname === "/dashboard");
        await settle(500);
        if ((await page.evaluate(() => document.documentElement.lang)) !== L) {
          // On a phone a message may lie over the button for a moment
          const button = await page.waitForFunction((t) => [...document.querySelectorAll("button, [role=menuitem], [role=option]")].find((e) => e.offsetParent && e.innerText.trim() === t), {}, lang[L]);
          await button.evaluate((e) => e.click());
        }
        await page.waitForFunction((l) => document.documentElement.lang === l, {}, L);
      }
      return page;
    };
    const guest = await open(null, 360, 640, 2);
    await guest.visit("/auth/login"); await guest.snap("login");
    const boss = await open("maamule", 1200, 750);
    await boss.waitForSelector("h1"); await boss.snap("dashboard");
    const text = await boss.text();
    ok(`${L}: dashboard is in the right language`, text.includes(L === "so" ? "Guudmar" : "Dashboard") && !/\b(dashboard|nav|common)\.\w+/.test(text));
    await restOn(FRIDAY);
    await boss.visit("/settings/school"); await boss.snap("school");
    await restOn(4);
    await boss.visit("/academics/classes"); await boss.press("8A"); await boss.waitForFunction(() => /classes\/\d+/.test(location.pathname)); await settle(600); await boss.snap("class");
    await boss.visit("/students/import"); await boss.snap("import");
    await boss.visit("/fees/invoices"); await boss.snap("invoices");
    await boss.visit("/fees/outstanding"); await boss.snap("outstanding");
    await boss.visit("/report-cards"); await boss.pick("#cards-class", "8A"); await settle(800); await boss.snap("cards");
    const teacher = await open("macallin", 1200, 750);
    await teacher.visit("/grades"); await settle(500);
    await (await teacher.waitForFunction(() => document.querySelector("main a[href^='/grades/']"))).click();
    await teacher.waitForSelector("h1"); await settle(900); await teacher.snap("grades");
    const t2 = await open("macallin", 360, 640, 2);
    await (await t2.waitForFunction(() => document.querySelector("main a[href^='/attendance/']"))).click();
    await t2.waitForSelector("[role=group][aria-label]"); await t2.snap("attendance");
    const cash = await open("xisaabiye", 360, 640, 2);
    await cash.visit("/fees/payments/new"); await cash.type("main input", "Cali Axmed");
    await (await cash.waitForFunction(() => document.querySelector("main li button"))).click(); await settle(1000); await cash.snap("payment");
    const parent = await open("0900000001", 360, 640, 2);
    await parent.snap("parent");
    const reader = await open(null, 1200, 850);
    await reader.visit("/guide"); await reader.evaluate(async () => { for (const i of document.images) { i.loading = "eager"; await i.decode().catch(() => {}); } });
    ok(`${L}: every picture of the guide`, await reader.evaluate(() => document.images.length >= 11 && [...document.images].every((i) => i.naturalWidth)));
    await reader.screenshot({ path: filePath(`p6-guide-${L}.png`), fullPage: true });
    await reader.pdf({ path: filePath(`guide-${L}.pdf`), format: "A4", margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" } });
    await reader.visit("/"); await reader.screenshot({ path: filePath(`p6-landing-${L}.png`), fullPage: true });
    const small = await open(null, 360, 740);
    for (const p of ["/", "/guide", "/contact"]) { await small.visit(p); ok(`${L} ${p}: 360px`, (await small.overflow()) <= 0); }
    if (L === "so") {
      // A file of the old release is gone: one reload, and the page opens
      const old = await open(null, 1000, 700); let dropped = 0;
      await old.setRequestInterception(true);
      let reported = 0;
      old.on("request", (r) => { if (/client-errors/.test(r.url())) reported++; return /ContactPage/.test(r.url()) && !dropped++ ? r.respond({ status: 404 }) : r.continue(); });
      await old.visit("/"); await old.press("Nala soo xidhiidh");
      ok("a page of an older release reloads itself", (await old.has("Jigjiga, Itoobiya")) && dropped === 2, String(dropped));
      ok("no crash is reported for it", reported === 0, String(reported));
      await boss.click("[data-sidebar=user]"); ok("guide and help in the menu", (await boss.has("Hagaha isticmaalka")) && (await boss.has("Caawimo weydiiso")));
      await boss.shot("p6-menu");
      await boss.keyboard.press("Escape"); await boss.click("[data-sidebar=header] a");
      ok("the logo leads to the front page, and back", (await boss.has("Waxa SOMclass qabto")) && new URL(boss.url()).pathname === "/" && !!(await boss.$('header a[href="/dashboard"]')));
    }
  }
} catch (error) {
  await stopped(error);
}
await finish();
