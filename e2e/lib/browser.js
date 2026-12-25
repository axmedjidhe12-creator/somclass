// What every browser test uses: Chrome, people signing in, and the result.
// run.js starts the API and the web app, then each test file on its own.
import puppeteer from "puppeteer-core";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chrome } from "./chrome.js";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const WEB = process.env.E2E_WEB ?? "http://localhost:5190";
export const API = process.env.E2E_API ?? "http://localhost:4191";
/** Loads a module of the backend, e.g. backend("./utils/studentSheet"). */
export const backend = createRequire(join(ROOT, "backend", "package.json"));

const name = basename(process.argv[1], ".js");
export const OUT = process.env.E2E_OUT ?? join(ROOT, "e2e", "output", name);
mkdirSync(OUT, { recursive: true });
/** A file in this test's output folder. */
export const filePath = (file) => join(OUT, file);
const SHOTS = process.env.E2E_SHOTS === "1";

export const settle = (ms = 1200) => new Promise((resolve) => setTimeout(resolve, ms));

/** Starts Chrome. `args` are added to its command line, e.g. --lang=en-GB. */
export async function start({ args = [] } = {}) {
  const browser = await puppeteer.launch({
    executablePath: chrome(),
    headless: true,
    args: ["--no-first-run", "--disable-extensions", ...args],
  });
  let failed = 0;
  let passed = 0;
  const problems = [];

  const ok = (check, value, extra = "") => {
    if (value) passed++;
    else failed++;
    console.log(`${value ? "ok  " : "FAIL"} ${check} ${value ? "" : extra}`);
  };

  /** A new person with a browser of their own, at this screen size. */
  async function person(width = 1280, height = 850) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    await page.setViewport({ width, height });
    page.on("pageerror", (error) => console.log(`PAGE ERROR ${page.url()}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console ${page.url()}: ${message.text().slice(0, 250)}`);
    });
    page.go = async (path) => {
      await page.goto(WEB + path, { waitUntil: "networkidle2" });
      await page.waitForFunction(() => !document.querySelector("[role=status]") && document.body.innerText.trim());
    };
    page.text = () => page.evaluate(() => document.body.innerText);
    page.has = (text) =>
      page.waitForFunction((t) => document.body.innerText.includes(t), {}, text).then(() => true, () => false);
    page.fill = async (id, value) => {
      const selector = `[id="${id}"]`;
      await page.waitForSelector(selector);
      await page.click(selector, { count: 3 });
      await page.type(selector, value);
    };
    page.press = async (text, scope = "button, a[role=button], a, [role=menuitem], [role=option]") => {
      const handle = await page.waitForFunction(
        (t, s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent && e.innerText.trim() === t && !e.disabled).at(-1),
        {}, text, scope);
      await handle.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await handle.click();
    };
    // Pictures of each step, only with --shots: they are slow on a slow disk
    page.shot = (file) => (SHOTS ? page.screenshot({ path: filePath(`${file}.png`), fullPage: true }) : Promise.resolve());
    page.overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    return page;
  }

  /** The more helpers of the pages of a school. */
  function extend(page) {
    // A date field: the value as the browser keeps it, whatever the device shows
    page.date = (id, value) =>
      page.waitForSelector(`[id="${id}"]`).then((input) =>
        input.evaluate((e, v) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v);
          e.dispatchEvent(new Event("input", { bubbles: true }));
        }, value)
      );
    // Styled select: open it, press the choice
    page.choose = async (id, text) => {
      await page.waitForSelector(`[id="${id}"]`);
      await page.click(`[id="${id}"]`);
      await page.press(text, "[role=option]");
      await page.waitForFunction(() => ![...document.querySelectorAll("[role=option]")].some((e) => e.offsetParent));
    };
    page.pick = async (selector, text) => {
      const value = await page.waitForFunction(
        (s, t) => [...(document.querySelector(s)?.options ?? [])].find((o) => o.innerText.trim().startsWith(t))?.value,
        {}, selector, text);
      await page.select(selector, await value.jsonValue());
    };
    page.submitDialog = async () => {
      await page.click("[role=dialog] button[type=submit]");
      await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    };
    page.confirm = async () => {
      await page.waitForSelector("[role=alertdialog] button[type=submit]");
      await page.click("[role=alertdialog] button[type=submit]");
      await page.waitForFunction(() => !document.querySelector("[role=alertdialog]"));
    };
    // The row menu in the list item or table row that contains this text
    page.menu = async (text, action) => {
      const handle = await page.waitForFunction(
        (t) => [...document.querySelectorAll("section > div, li, tr")]
          .filter((e) => e.offsetParent && e.innerText.includes(t) && e.querySelector("[aria-haspopup=menu]"))
          .sort((a, b) => a.innerText.length - b.innerText.length)[0]?.querySelector("[aria-haspopup=menu]"),
        {}, text);
      await handle.click();
      await page.press(action, "[role=menuitem]");
    };
    return page;
  }

  /** The temporary password shown in the dialog. */
  const tempPassword = async (page) => {
    await page.waitForSelector("[role=dialog] code.text-base");
    return page.$eval("[role=dialog] code.text-base", (e) => e.innerText.trim());
  };

  /** A school account with `code`, the Super Admin without. */
  async function login(page, { code, username, password }) {
    await page.go(code ? "/auth/login" : "/platform/login");
    if (code) await page.fill("schoolCode", code);
    await page.fill("identifier", username);
    await page.fill("password", password);
    await page.click("form button[type=submit]");
  }

  async function replacePassword(page, from, to) {
    await page.waitForFunction(() => location.pathname === "/auth/change-password");
    await page.fill("currentPassword", from);
    await page.fill("newPassword", to);
    await page.fill("confirmPassword", to);
    await page.press("Beddel password-ka");
    await page.waitForFunction(() => location.pathname === "/dashboard");
  }

  /** The test could not go on: say where, with a picture of each page. */
  async function stopped(error) {
    failed++;
    console.log("STOPPED", error.stack.split("\n").filter((line) => /Error|e2e[\\/]tests/.test(line)).join("\n"));
    for (const [c, context] of browser.browserContexts().entries())
      for (const [i, page] of (await context.pages()).entries())
        if (page.url().startsWith(WEB)) {
          console.log("at", page.url());
          await page.screenshot({ path: filePath(`stopped-${c}-${i}.png`) }).catch(() => {});
        }
  }

  /** Prints the result and ends the test. */
  async function finish() {
    // Errors the tests cause on purpose (wrong password, a page that is denied) land here too
    console.log([...new Set(problems)].map((line) => `note ${line}`).join("\n"));
    console.log(failed ? `${failed} FAILED, ${passed} passed` : `ALL OK, ${passed} passed`);
    await browser.close();
    process.exit(failed ? 1 : 0);
  }

  return { browser, ok, person, extend, login, replacePassword, tempPassword, stopped, finish };
}
