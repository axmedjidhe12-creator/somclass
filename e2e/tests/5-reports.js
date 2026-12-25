// Phase 5: dashboards, report cards, WhatsApp texts, announcements, export, Ethiopian dates.
import { readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { API, WEB, filePath, start } from "../lib/browser.js";
import { SCHOOL_YEAR, TODAY, YY, addDays, ethiopian, monthEnd, monthStart, somaliMonth } from "../lib/dates.js";
import { PASSWORD as PASS } from "../fixtures/accounts.js";

const { browser, ok, person, extend, login, stopped, finish } = await start();
// Three days of last week and last month's fees
const days = [addDays(TODAY, -9), addDays(TODAY, -8), addDays(TODAY, -7)];
const lastMonth = monthStart(TODAY, -1);
const periodName = somaliMonth(lastMonth);

try {
  //#region data through the API
  const call = async (method, path, token, body, extra = {}) => {
    const res = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json", Origin: WEB, "X-Requested-With": "XMLHttpRequest", ...(token && { Authorization: `Bearer ${token}` }), ...extra },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw Error(`${method} ${path} ${res.status} ${JSON.stringify(data)}`);
    return data;
  };
  const token = (await call("POST", "/api/auth/login", null, { schoolCode: "TIJAABO", identifier: "maamule", password: PASS })).accessToken;
  const get = (path) => call("GET", path, token);
  // Every day is a school day here, whatever day the test runs
  await call("PATCH", "/api/school", token, { weekend_days: [] });
  const classes = await get("/api/classes");
  const class8 = await get(`/api/classes/${classes.find(({ name }) => name === "8A").id}`);
  const year = (await get("/api/academic-years"))[0];
  const term = year.terms[0];
  const MARKS = { Cali: 88, Khadar: 85, Nimco: 85, Sagal: 80 };
  const markOf = (student) => MARKS[student.full_name.split(" ")[0]];
  const [last, ...rest] = [...class8.class_subjects].reverse();
  const enter = async (subject) => {
    const sheet = await get(`/api/grades/sheet?classSubjectId=${subject.id}&termId=${term.id}`);
    const about = { class_subject_id: subject.id, term_id: term.id };
    // 20 + 20 + 10 + 50, in halves
    const scores = sheet.students.flatMap((student) => {
      const total = markOf(student);
      return [17, 17.5, 8, total - 42.5].map((score, i) => ({ student_id: student.id, component_id: sheet.components[i].id, score }));
    });
    await call("PUT", "/api/grades/sheet", token, { ...about, scores });
    await call("POST", "/api/grades/submit", token, { ...about, confirm_missing: true });
  };
  const publish = () => call("POST", `/api/terms/${term.id}/publish`, token, { class_id: class8.id });
  for (const subject of rest) await enter(subject);
  await publish();
  const ids = Object.fromEntries(class8.students.map((student) => [student.full_name.split(" ")[0], student.id]));
  for (const date of days) {
    await call("PUT", "/api/attendance", token, { class_id: class8.id, date, records: class8.students.map(({ id }) => ({ student_id: id, status: id === ids.Cali && date !== days[0] ? "absent" : "present" })) });
  }
  const item = await call("POST", "/api/fees/items", token, { academic_year_id: year.id, name: "Waxbarasho", amount: "1500", frequency: "monthly", class_ids: [class8.id] });
  const period = await call("POST", "/api/fees/billing-periods", token, { academic_year_id: year.id, name: periodName, type: "month", start_date: lastMonth, end_date: monthEnd(lastMonth), due_date: addDays(lastMonth, 9) });
  await call("POST", "/api/fees/invoices/generate", token, { billing_period_id: period.id });
  ok("data", item.id && period.id);

  // A real PNG: a green disc
  const size = 200;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const inside = Math.hypot(x - 100, y - 100) < 96;
    raw.set([15, 118, 110, inside ? 255 : 0], y * (size * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4), crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const logo = filePath("logo.png");
  writeFileSync(logo, Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
  //#endregion

  const arrive = async (username, width, height) => {
    const page = extend(await person(width, height));
    await login(page, { code: "TIJAABO", username, password: PASS });
    await page.waitForFunction(() => location.pathname === "/dashboard");
    page.ready = () => page.waitForFunction(() => document.querySelector("h1") && !document.querySelector("svg[role=status]"));
    page.go = async (path) => {
      await page.goto(WEB + path, { waitUntil: "networkidle2" });
      await page.ready();
    };
    page.gone = () => page.waitForFunction(() => !document.querySelector("[role=dialog], [role=alertdialog]"));
    page.fits = async (name) => ok(`${name}: no sideways scrolling`, (await page.overflow()) <= 0, String(await page.overflow()));
    page.waText = async () => {
      await page.waitForSelector("[role=dialog] a[href*='wa.me']");
      return decodeURIComponent(await page.$eval("[role=dialog] a[href*='wa.me']", (a) => a.href));
    };
    page.escape = async () => {
      await page.keyboard.press("Escape");
      await page.gone();
    };
    await page.ready();
    return page;
  };
  const pagesOf = (name) => (readFileSync(filePath(name), "latin1").match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
  const loaded = (page) => page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth) && document.images.length);

  const boss = await arrive("maamule");
  //#region dashboard and settings
  ok("admin: attendance today", (await boss.has("Xaadiriska maanta")) && (await boss.has("0 ka mid ah 3 fasal")));
  ok("admin: missing grades", (await boss.has("Maaddooyin dhibcahoodu maqan yihiin")) && (await boss.has("Macallimiinta")));
  await boss.shot("p5-01-dashboard");
  await boss.go("/settings/school");
  await (await boss.waitForSelector("input[type=file]")).uploadFile(logo);
  ok("logo in the menu", await boss.waitForFunction(() => [...document.querySelectorAll("[data-slot=sidebar] img")].some((i) => i.naturalWidth === 200)).then(() => true, () => false));
  ok("rank is on, Somali and Gregorian", (await boss.has("Kaalinta ku tus warqadda natiijada")) && (await boss.has("Miilaadi (25/03/2026)")));
  await boss.shot("p5-02-school");
  //#endregion

  //#region report cards
  await boss.go("/report-cards");
  await boss.pick("#cards-class", "8A");
  ok("one subject is not published", (await boss.has("Weli lama daabicin: " + last.subject.name)) && (await boss.has("Ma dhammaystirna")));
  await enter(last);
  await publish();
  await boss.reload({ waitUntil: "networkidle2" });
  ok("ranks 1, 2, 2, 4", (await boss.has("Kaalinta 1 ee 4")) && (await boss.has("Kaalinta 4 ee 4")) && (await boss.text()).split("Kaalinta 2 ee 4").length === 3 && !(await boss.text()).includes("Kaalinta 3"));
  ok("nothing missing any more", !(await boss.text()).includes("Ma dhammaystirna"));
  await (await boss.waitForFunction(() => [...document.querySelectorAll("li, tr")].filter((e) => e.innerText.includes("Cali Axmed")).at(-1)?.querySelectorAll("button") && [...[...document.querySelectorAll("li, tr")].filter((e) => e.innerText.includes("Cali Axmed")).at(-1).querySelectorAll("button")].find((b) => b.innerText.trim() === "Ku dar faallo"))).click();
  await boss.waitForSelector("[role=dialog] textarea");
  await boss.type("#class_teacher_comment", "Arday dadaal badan.\nHa sii wado.");
  await boss.type("#director_comment", "Waan ku faraxsanahay natiijadan.");
  await boss.submitDialog();
  ok("comments saved", await boss.has("Beddel faallada"));
  await boss.shot("p5-03-cards");
  await boss.press("Falanqaynta fasalka", "[role=tab]");
  ok("analysis", (await boss.has("100% (4/4)")) && (await boss.has("84.5")) && (await boss.has("Kala horraynta ardayda")));
  await boss.shot("p5-04-analysis");
  await boss.press("Warqadaha natiijada", "[role=tab]");
  await boss.press("Daabac warqadaha oo dhan (4)");
  await boss.waitForFunction(() => document.querySelectorAll("article").length === 4);
  await loaded(boss);
  await boss.shot("p5-05-print");
  await boss.pdf({ path: filePath("cards.pdf"), preferCSSPageSize: true, printBackground: true });
  ok("one page per student", pagesOf("cards.pdf") === 4, String(pagesOf("cards.pdf")));
  await boss.waitForFunction(() => !document.querySelector("[data-sonner-toast]"));
  await boss.press("English");
  ok("card in English, app in Somali", (await boss.has("REPORT CARD")) && (await boss.has("Dib u noqo")));
  ok("the last student has a rank and a comment box", (await boss.$$eval("article", (a) => a.at(-1).innerText)).includes("Comment of the director"));
  // Twelve subjects must still fit on one page
  await boss.evaluate(() => {
    const body = document.querySelector("article tbody");
    for (let i = 0; i < 9; i++) body.append(body.rows[0].cloneNode(true));
  });
  await boss.pdf({ path: filePath("cards-14.pdf"), preferCSSPageSize: true });
  ok("14 subjects fit on a page", pagesOf("cards-14.pdf") === 4, String(pagesOf("cards-14.pdf")));
  await boss.press("Dib u noqo");
  ok("back to the same class", await boss.waitForFunction(() => location.pathname === "/report-cards" && document.querySelector("#cards-class")?.selectedOptions[0]?.innerText === "8A").then(() => true, () => false));

  await (await boss.waitForSelector('button[aria-label="WhatsApp ugu qor Cali Axmed Warsame"]')).click();
  let text = await boss.waText();
  ok("results message", text.startsWith("https://wa.me/251900000001?") && text.includes("Celceliska: 88 / 100"), text);
  await boss.shot("p5-06-message");
  await boss.escape();
  //#endregion

  //#region texts, log
  await boss.go("/messages");
  const edit = await boss.waitForFunction(() => [...document.querySelectorAll("li")].find((li) => li.querySelector("h2")?.innerText.startsWith("Maqnaansho"))?.querySelector("button"));
  await edit.click();
  await boss.waitForSelector("#text-so");
  await boss.click("#text-so", { count: 3 });
  await boss.type("#text-so", " {magac}");
  await boss.click("[role=dialog] [data-slot=dialog-footer] button:last-of-type");
  ok("unknown word refused", await boss.has("aan fariintan laga buuxin karin"));
  await boss.evaluate(() => {
    const area = document.querySelector("#text-so");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(area, "Waalid {parent_name}: {student_name} ({class_name}) maanta ma iman, {date}. — {school_name}");
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await boss.shot("p5-07-template");
  await boss.press("Kaydi", "[role=dialog] button");
  await boss.gone();
  ok("own text", (await boss.has("Waalid {parent_name}")) && (await boss.has("Waa la beddelay")));
  await boss.shot("p5-08-messages");

  const teacher = await arrive("macallin", 360, 740);
  ok("teacher: attendance and grades to do", (await teacher.has("Xaadiriska 8A")) && (await teacher.has("Dhibcaha aad geli la'dahay")) && (await teacher.has("Fasalladayda")));
  await teacher.shot("p5m-01-teacher");
  await teacher.fits("teacher dashboard");
  await teacher.press("Xaadiriska 8A");
  await (await teacher.waitForFunction(() => [...(document.querySelector('[role=group][aria-label^="Cali Axmed"]')?.querySelectorAll("button") ?? [])].find((b) => b.innerText.trim() === "Maqan"))).click();
  await teacher.press("Kaydi xaadiriska");
  await teacher.press("U sheeg waalidka");
  text = await teacher.waText();
  ok("the school's own text", text.includes("Waalid Axmed Warsame Cali: Cali Axmed Warsame (8A) maanta ma iman, "), text);
  await teacher.shot("p5m-02-message");
  await teacher.evaluate(() => document.querySelector("[role=dialog] a[href*='wa.me']").addEventListener("click", (e) => e.preventDefault()));
  const logged = teacher.waitForResponse((res) => res.url().endsWith("/api/messages/log") && res.request().method() === "POST");
  await teacher.press("Ku fur WhatsApp");
  ok("opening is logged", (await logged).status() === 201);
  await teacher.escape();
  ok("teacher has no templates", !(await teacher.text()).includes("Fariimaha WhatsApp"));
  await teacher.go("/dashboard");
  ok("attendance done", await teacher.has("fasalladaada oo dhan waa la qaaday"));

  await boss.go("/messages");
  await boss.press("Diiwaanka", "[role=tab]");
  ok("log", (await boss.has("Cabdi Nuur · ")) && (await boss.has("+251900000001")) && (await boss.has("Maqnaansho · Cali Axmed Warsame")));
  await boss.shot("p5-09-log");
  //#endregion

  //#region announcements
  await boss.go("/announcements");
  await boss.press("Ogeysiis cusub");
  await boss.fill("title", "Shirka waalidiinta");
  await boss.type("#body", "Sabtida soo socota 9:00 subaxnimo.\nFadlan waqtiga ku imow.");
  await boss.choose("audience", "Hal fasal");
  await boss.choose("class_id", "8A");
  await boss.shot("p5-10-announcement");
  await boss.submitDialog();
  ok("announcement for one class", (await boss.has("Shirka waalidiinta")) && (await boss.has("8A")));
  await boss.press("Ogeysiis cusub");
  await boss.fill("title", "Shir shaqaalaha");
  await boss.type("#body", "Khamiista.");
  await boss.choose("audience", "Shaqaalaha");
  await boss.submitDialog();
  await boss.menu("Shir shaqaalaha", "Wax ka beddel");
  await boss.waitForSelector("#title");
  ok("edit has the values", (await boss.$eval("#title", (e) => e.value)) === "Shir shaqaalaha");
  await boss.fill("title", "Shirka shaqaalaha");
  await boss.submitDialog();
  ok("edited", await boss.has("Shirka shaqaalaha"));
  await boss.shot("p5-11-announcements");
  //#endregion

  //#region a parent and a student on a phone
  const parent = await arrive("0900000001", 360, 740);
  ok("parent: notice, marks, attendance, balance", (await parent.has("Shirka waalidiinta")) && (await parent.has("88 · Teeramka 1")) && (await parent.has("% · ")) && (await parent.has("1,500 ETB")));
  ok("not the staff notice", !(await parent.text()).includes("Shirka shaqaalaha"));
  await parent.fits("parent dashboard");
  await parent.shot("p5m-03-parent");
  await parent.go(`/students/${ids.Cali}/grades`);
  await parent.press("Warqadda natiijada");
  await parent.waitForSelector("article");
  await loaded(parent);
  ok("the parent reads the card", (await parent.has("Arday dadaal badan.")) && (await parent.has("KAALINTA")) || (await parent.has("Kaalinta")));
  await parent.fits("report card");
  ok("the totals are in view", await parent.$$eval("article tbody tr td:last-child", (cells) => cells.every((c) => c.getBoundingClientRect().right <= 360 && c.offsetWidth)));
  await parent.shot("p5m-04-card");
  await parent.pdf({ path: filePath("card-parent.pdf"), preferCSSPageSize: true, printBackground: true });
  ok("one page from a phone", pagesOf("card-parent.pdf") === 1, String(pagesOf("card-parent.pdf")));
  await parent.go(`/report-cards/print?student=${ids.Khadar}&term=${term.id}`).catch(() => {});
  ok("not of another child", (await parent.has("Boggan lama soo rari karin")) && !(await parent.text()).includes("Khadar"));
  await parent.go("/announcements");
  await parent.shot("p5m-05-announcements");
  const student = await arrive(`tijaabo-${YY}-0001`, 360, 740);
  ok("student: marks, attendance, notice", (await student.has("88 · Teeramka 1")) && (await student.has("Shirka waalidiinta")) && !(await student.text()).includes("1,500 ETB"));
  await student.shot("p5m-06-student");
  //#endregion

  //#region accountant, receipt, reminders
  const cash = await arrive("xisaabiye");
  ok("accountant dashboard", (await cash.has("Lacag diiwaangeli")) && !(await cash.text()).includes("Xaadiriska maanta"));
  await cash.go("/fees/outstanding");
  await cash.press("Xasuusi waalidka 4 arday");
  text = await cash.waText();
  ok("first reminder", (await cash.has("1 / 4")) && text.includes(`1,500 ETB (${periodName})`), text);
  await cash.press("English", "[role=dialog] button");
  ok("in English", await cash.waitForFunction(() => document.querySelector("[role=dialog] textarea")?.value.startsWith("Dear ")).then(() => true, () => false));
  await cash.shot("p5-12-reminder");
  await cash.press("Waalidka xiga");
  ok("the next one, still in English", (await cash.has("2 / 4")) && (await cash.waitForFunction(() => document.querySelector("[role=dialog] textarea")?.value.startsWith("Dear ")).then(() => true, () => false)));
  await cash.escape();
  const cashToken = (await call("POST", "/api/auth/login", null, { schoolCode: "TIJAABO", identifier: "xisaabiye", password: PASS })).accessToken;
  const payment = await call("POST", "/api/fees/payments", cashToken, { student_id: ids.Cali, amount: "500", method: "cash", paid_on: TODAY }, { "Idempotency-Key": crypto.randomUUID() });
  await cash.go(`/fees/receipts/${payment.id}`);
  await loaded(cash);
  await cash.press("WhatsApp");
  text = await cash.waText();
  ok("receipt message", text.includes(payment.receipt_no) && text.includes("Weli lagu leeyahay: 1,000 ETB"), text);
  await cash.escape();
  await cash.shot("p5-13-receipt");
  await cash.pdf({ path: filePath("receipt-logo.pdf"), preferCSSPageSize: true });
  ok("receipt with a logo on one page", pagesOf("receipt-logo.pdf") === 1);
  //#endregion

  //#region export, Ethiopian dates, no rank
  await boss.go("/settings/export");
  const answer = boss.waitForResponse((res) => res.url().includes("/export/attendance"));
  await (await boss.waitForSelector('button[aria-label="Xaadiriska: Excel"]')).click();
  ok("export", (await answer).status() === 200);
  await boss.shot("p5-14-export");
  await boss.go("/settings/school");
  await boss.waitForSelector("#calendar");
  await boss.choose("calendar", "Itoobiyaan (16 Megabit 2018)");
  await (await boss.waitForFunction(() => document.querySelector("form [role=switch]"))).click();
  await boss.press("Kaydi");
  ok("saved", await boss.has("Waa la kaydiyay"));
  await boss.go(`/report-cards/print?class=${class8.id}&term=${term.id}`);
  // Printed today: a day of an Ethiopian month, not the Gregorian date
  ok("Ethiopian date on the card", await boss.waitForFunction(() => /\b\d{1,2} (Meskerem|Tekemt|Hedar|Tahsas|Ter|Yekatit|Megabit|Miazia|Genbot|Sene|Hamle|Nehasse|Pagumen) 20\d\d\b/.test(document.body.innerText)).then(() => true, () => false));
  ok("no rank on the card", !(await boss.text()).includes("Kaalinta"));
  await boss.go(`/students/${ids.Cali}`);
  ok("and in the app", await boss.has(ethiopian(SCHOOL_YEAR.start)));
  await boss.shot("p5-15-student");
  await boss.go("/activity");
  ok("activity", (await boss.has("Faallada warqadda natiijada waa la beddelay")) && (await boss.has("Xogta dugsiga waa la soo dejiyay")));
  await boss.shot("p5-16-activity");
  await boss.go("/parents");
  ok("WhatsApp beside each phone", (await boss.$$('td button[aria-label^="WhatsApp ugu qor"]')).length === 8, String((await boss.$$('td button[aria-label^="WhatsApp ugu qor"]')).length));
  await boss.shot("p5-17-parents");
  await boss.go("/users");
  await boss.shot("p5-18-users");
  //#endregion

  const phone = await arrive("maamule", 360, 740);
  for (const path of ["/dashboard", "/report-cards", "/messages", "/announcements", "/settings/school", "/settings/export", "/parents", "/fees/outstanding", `/students/${ids.Cali}`]) {
    await phone.go(path);
    await phone.fits(path);
    await phone.shot(`p5m-admin${path.replaceAll("/", "-")}`);
  }
  await phone.go("/report-cards");
  await phone.pick("#cards-class", "8A");
  await phone.press("Falanqaynta fasalka", "[role=tab]");
  await phone.has("Kala horraynta");
  await phone.fits("analysis");
  await phone.shot("p5m-07-analysis");
} catch (error) {
  await stopped(error);
}
await finish();
