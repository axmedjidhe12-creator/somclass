// Phase 3: fees, invoices, payments and receipts, the outstanding list, reports.
import { filePath, settle, start } from "../lib/browser.js";
import { SCHOOL_YEAR, YEAR } from "../lib/dates.js";
import { PASSWORD as PASS } from "../fixtures/accounts.js";

const { ok, person, extend, login, stopped, finish } = await start();
const receipt1 = `TIJAABO-${YEAR}-000001`;

try {
  const enter = async (username) => {
    const page = extend(await person());
    await login(page, { code: "TIJAABO", username, password: PASS });
    await page.waitForFunction(() => location.pathname === "/dashboard");
    await settle(800);
    return page;
  };
  const noDialog = (page) => page.waitForFunction(() => !document.querySelector("[role=dialog]"));
  const reason = async (page, text) => {
    await page.waitForSelector("[role=alertdialog] textarea");
    await page.type("[role=alertdialog] textarea", text);
  };
  const boss = await enter("maamule");
  await boss.go("/fees/invoices");
  ok("invoices ask for the setup first", await boss.has("Marka hore samee noocyada lacagta"));
  await boss.go("/fees/setup");
  const item = async (name, amount, frequency, classes = []) => {
    await boss.press("Nooc cusub");
    await boss.fill("name", name);
    await boss.fill("amount", amount);
    await boss.choose("frequency", frequency);
    for (const c of classes) await boss.press(c, "[role=dialog] label");
    if (classes.length) await boss.shot("p3-01-item");
    await boss.submitDialog();
    ok(`item ${name}`, await boss.has(name));
  };
  await item("Lacagta bisha", "500", "Bil kasta");
  await item("Diiwaangelin", "300", "Hal mar");
  await item("Shaybaadhka", "120.50", "Bil kasta", ["8A", "9A"]);
  ok("item names its classes", await boss.has("8A, 9A"));
  await boss.shot("p3-02-items");
  await boss.press("Bilaha biilasha", "[role=tab]");
  await boss.press("Samee bilaha sannadka");
  await settle(400);
  await boss.shot("p3-03-wizard");
  await boss.submitDialog();
  await boss.waitForFunction((n) => document.querySelectorAll("tbody tr").length === n, {}, SCHOOL_YEAR.months);
  ok("a month for each month of the year", true);
  await settle(500);
  await boss.shot("p3-04-periods");

  // Discount
  await boss.go("/students");
  await (await boss.waitForFunction(() => [...document.querySelectorAll('td a')].find((e) => e.innerText.includes('Cali Axmed Warsame')))).click();
  await boss.press("Xisaabta lacagta");
  const cali = new URL(await boss.waitForFunction(() => /\/fees$/.test(location.pathname) && location.href).then((h) => h.jsonValue())).pathname;
  await boss.press("Qiimo u dhim");
  await boss.fill("value", "50");
  await boss.fill("reason", "Waa agoon");
  await settle(300);
  await boss.shot("p3-05-discount");
  await boss.submitDialog();
  ok("discount listed", (await boss.has("50%")) && (await boss.has("Waa agoon")));

  // Invoices
  await boss.go("/fees/invoices");
  const period = (start) => boss.evaluate((s) => {
    const select = document.querySelector("#invoice-period");
    return [...select.options].find((o) => o.innerText.startsWith(s)).value;
  }, start).then((v) => boss.select("#invoice-period", v));
  const names = await boss.$$eval("#invoice-period option", (o) => o.map((e) => e.innerText));
  ok("opens on this month", (await boss.$eval("#invoice-period", (e) => e.selectedIndex)) === SCHOOL_YEAR.thisMonth);
  // From the first month of the year to this one
  for (const [n, name] of names.slice(0, SCHOOL_YEAR.thisMonth + 1).entries()) {
    await period(name.split(" (")[0]);
    await boss.press("Samee biilasha");
    await boss.waitForFunction(() => [...document.querySelectorAll("[role=dialog] button")].some((b) => /Samee \d+ biil/.test(b.innerText) && !b.disabled));
    if (!n) { await settle(300); await boss.shot("p3-06-generate"); }
    await boss.evaluate(() => [...document.querySelectorAll("[role=dialog] button")].find((b) => /Samee \d+ biil/.test(b.innerText)).click());
    await noDialog(boss);
  }
  await settle(800);
  await boss.shot("p3-07-invoices");

  // Accountant
  const cash = await enter("xisaabiye");
  await cash.shot("p3-08-accountant");
  await cash.go("/fees/payments/new");
  await cash.type("input[type=search], main input", "Cali");
  await cash.evaluate(() => 0);
  await (await cash.waitForFunction(() => [...document.querySelectorAll("li button")].find((b) => b.innerText.includes("Cali Axmed")))).click();
  await cash.fill("amount", "700");
  await cash.press("Mobile money");
  await cash.fill("reference", "TX-99812");
  await settle(300);
  await cash.shot("p3-09-payment");
  await cash.press("Diiwaangeli 700 ETB");
  await settle(300);
  await cash.shot("p3-10-confirm");
  await cash.confirm();
  await cash.waitForFunction(() => /\/fees\/receipts\/\d+$/.test(location.pathname));
  ok("receipt", (await cash.has(receipt1)) && (await cash.has("TX-99812")));
  await settle(500);
  await cash.shot("p3-11-receipt-a5");
  await cash.pdf({ path: filePath("receipt-a5.pdf"), preferCSSPageSize: true });
  await cash.waitForFunction(() => !document.querySelector("[data-sonner-toast]")).catch(() => {}); await cash.press("80 mm");
  await settle(300);
  await cash.shot("p3-12-receipt-80");
  await cash.pdf({ path: filePath("receipt-80.pdf"), preferCSSPageSize: true });
  await cash.press("WhatsApp");
  await cash.waitForSelector("[role=dialog] a[href*='wa.me']");
  const wa = await cash.$$eval("a", (a) => a.map((e) => e.href).find((h) => h.includes("wa.me")));
  ok("WhatsApp goes to the parent", wa?.startsWith("https://wa.me/251900000001?text="));
  await cash.keyboard.press("Escape");
  await cash.waitForFunction(() => !document.querySelector("[role=dialog]"));
  const receipt = new URL(cash.url()).pathname;
  await cash.go("/fees/payments");
  ok("accountant cannot cancel", (await cash.has(receipt1)) && !(await cash.$("td [aria-haspopup=menu]")));
  await cash.go("/fees/setup");
  await cash.shot("p3-13-accountant-setup");

  // Pay the whole balance of another one
  await cash.go("/fees/outstanding");
  await settle(400);
  await cash.shot("p3-14-outstanding");
  await cash.press("Xasuusi", "td button");
  ok("reminder text", await cash.waitForFunction(() => document.querySelector("[role=dialog] textarea")?.value.includes("Waxaan ku xasuusinaynaa")).then(() => true, () => false));
  await settle(300);
  await cash.shot("p3-15-reminder");
  await cash.keyboard.press("Escape");
  await cash.waitForFunction(() => !document.querySelector("[role=dialog]"));

  // Cancel
  await boss.go(cali);
  await settle(300);
  await boss.shot("p3-16-statement");
  await boss.menu(receipt1, "Baabi'i lacag-bixintan");
  await reason(boss, "Lacagta waxa loo qoray arday khaldan");
  await settle(200);
  await boss.shot("p3-17-cancel");
  await boss.confirm();
  ok("cancelled", await boss.has("La baabi'iyay"));
  await boss.go(receipt);
  await settle(300);
  ok("receipt says so", await boss.has("Lacagta waxa loo qoray arday khaldan"));
  await boss.shot("p3-18-cancelled");

  // Pay all, more than owed
  await cash.go(`/fees/payments/new?student=${cali.split("/")[2]}`);
  await cash.waitForSelector("#amount");
  await (await cash.waitForFunction(() => [...document.querySelectorAll("button")].find((e) => e.innerText.startsWith("Dhammaan:")))).click();
  await cash.fill("amount", "5000");
  ok("extra is announced", await cash.has("ayaa dheeraad ah"));
  await cash.click("button[type=submit]");
  await cash.confirm();
  await cash.waitForFunction(() => /\/fees\/receipts\/\d+$/.test(location.pathname));
  ok("next number", await cash.has(`TIJAABO-${YEAR}-000002`));
  await settle(400);
  await cash.shot("p3-19-credit-receipt");

  await cash.go("/fees/reports");
  await settle(300);
  ok("daily report counts 5,000", await cash.has("5,000"));
  await cash.shot("p3-20-daily");
  const download = cash.waitForResponse((r) => r.url().includes("/reports/export") && r.request().method() === "GET");
  await cash.press("Excel");
  ok("Excel", (await download).status() === 200);
  for (const [n, tab] of ["Bisha", "Fasalka"].entries()) {
    await cash.press(tab, "[role=tab]");
    await settle(900);
    await cash.shot(`p3-2${n + 1}-report`);
  }
  await cash.go("/dashboard");
  await settle(500);
  await cash.shot("p3-23-dashboard");

  // Void, restore, undo
  await boss.go("/fees/invoices");
  await settle(400);
  await boss.menu("Khadar Maxamed", "Buri biilka");
  await reason(boss, "Waa la dhaafay bishan");
  await boss.confirm();
  ok("void", await boss.has("La buriyay"));
  await boss.menu("La buriyay", "Dib u soo celi biilka");
  await boss.confirm();
  await boss.press("Biilasha ka noqo");
  await boss.fill("reason", "Qiimaha ayaa khaldanaa");
  await settle(300);
  await boss.shot("p3-24-undo");
  await boss.submitDialog();
  ok("undo says how many", await boss.waitForFunction(() => /\d+ biil waa la tirtiray, \d+ waa la daayay/.test(document.body.innerText)).then(() => true, () => false));

  // Parent
  const parent = await enter("0900000001");
  ok("parent sees the balance", await parent.has("Hore u bixiyay"));
  await parent.setViewport({ width: 360, height: 740 });
  await settle(400);
  await parent.shot("p3m-parent-dashboard");
  await parent.go(cali);
  await settle(300);
  ok("parent cannot change", !(await parent.text()).includes("Lacag diiwaangeli") && !(await parent.$("td [aria-haspopup=menu]")));
  ok("parent statement fits", (await parent.overflow()) <= 0);
  await parent.shot("p3m-parent-statement");
  await parent.go("/fees/outstanding");
  await settle(500);
  await parent.shot("p3m-parent-denied");
  ok("parent has no outstanding list", !(await parent.text()).includes("Khadar"));

  await boss.go("/activity");
  await settle(400);
  await boss.shot("p3-25-activity");
  ok("activity names fees", (await boss.has("Biilal ayaa laga noqday")) && (await boss.has("Lacag-bixin ayaa la baabi'iyay")));
  await boss.go("/settings");
  await boss.go(new URL(boss.url()).pathname);

  await boss.setViewport({ width: 360, height: 740 });
  for (const path of ["/dashboard", "/fees/setup", "/fees/invoices", "/fees/payments", "/fees/payments/new", `/fees/payments/new?student=${Number(cali.split("/")[2]) + 1}`, "/fees/outstanding", "/fees/reports", cali, receipt, "/activity"]) {
    await boss.go(path);
    await settle(400);
    const extra = await boss.overflow();
    ok(`360px fits: ${path}`, extra <= 0, `overflow ${extra}`);
    await boss.shot(`p3m${path.replace(/[/?=]/g, "-")}`);
  }
  await boss.go("/dashboard");
  await boss.evaluate(() => [...document.querySelectorAll("button")].find((b) => /^(English|EN)$/.test(b.innerText.trim()))?.click());
  await settle(800);
  await boss.setViewport({ width: 1280, height: 850 });
  await boss.go("/fees/outstanding");
  ok("English", await boss.has("Students who owe fees"));
  await boss.shot("p3-26-english");
} catch (error) {
  await stopped(error);
}
await finish();
