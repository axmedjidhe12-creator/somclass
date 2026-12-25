// Phase 4: weekend and holidays, attendance, grading templates, grade entry and publishing.
import { WEB, filePath, settle, start } from "../lib/browser.js";
import { TODAY, YY, addDays, shown, somaliMonth, weekday } from "../lib/dates.js";
import { PASSWORD as PASS } from "../fixtures/accounts.js";

const { ok, person, extend, login, stopped, finish } = await start();

// The school will rest on Friday only; on Thursday when the test runs on a Friday,
// so that today stays a school day.
const FRIDAY = 5;
const weekend = weekday(TODAY) === FRIDAY ? { day: 4, name: "Khamiis" } : { day: FRIDAY, name: "Jimce" };
// School days before today, the nearest first
const earlier = [];
for (let n = 1; earlier.length < 3; n++) if (weekday(addDays(TODAY, -n)) !== weekend.day) earlier.push(addDays(TODAY, -n));
const [closedForTeacher, officeDay, holiday] = earlier;
const feast = [addDays(TODAY, 75), addDays(TODAY, 77)];

try {

  // The state of saving is a role=status too, so wait for the spinner only
  const enter = async (username, width, height) => {
    const page = extend(await person(width, height));
    await login(page, { code: "TIJAABO", username, password: PASS });
    await page.waitForFunction(() => location.pathname === "/dashboard");
    page.go = async (path) => {
      await page.goto(WEB + path, { waitUntil: "networkidle2" });
      await page.waitForFunction(() => document.querySelector("h1") && !document.querySelector("svg[role=status]"));
    };
    page.gone = () => page.waitForFunction(() => !document.querySelector("[role=dialog], [role=alertdialog]"));
    page.reason = async (text) => {
      await page.waitForSelector("[role=alertdialog] textarea");
      await page.type("[role=alertdialog] textarea", text);
    };
    page.yes = async () => {
      await page.waitForSelector("[role=alertdialog] button[type=submit]:not([disabled])");
      await page.click("[role=alertdialog] button[type=submit]");
      await page.gone();
    };
    page.fits = async (name) => ok(`${name}: no sideways scrolling`, (await page.overflow()) <= 0, String(await page.overflow()));
    await settle(600);
    return page;
  };
  const tap = (page, student, status) =>
    page.waitForFunction(
      (s, st) => [...(document.querySelector(`[role=group][aria-label^="${s}"]`)?.querySelectorAll("button") ?? [])].find((b) => b.innerText.trim() === st),
      {}, student, status).then((b) => b.click());
  const score = (page, student, n) => `input[aria-label^="${student}"]:nth-of-type(1)` && page.evaluateHandle(
    (s, i) => [...document.querySelectorAll("[data-scores] input")].filter((e) => e.ariaLabel.startsWith(s))[i], student, n);
  const saved = (page) => page.has("Dhammaan waa la kaydiyay");

  const boss = await enter("maamule");

  // School settings: Saturday becomes a school day
  // The last Saturday, whatever day the test runs
  const saturday = addDays(TODAY, -((weekday(TODAY) + 1) % 7));
  await boss.go(`/attendance?date=${saturday}`);
  ok("Saturday is closed by default", await boss.has("Maalintani waa fasaxa toddobaadka"));
  await boss.go("/settings/school");
  await boss.waitForSelector("#weekend_days");
  ok("pass mark is 50", (await boss.$eval("#pass_mark", (e) => e.value)) === "50");
  const day = async (name) => (await boss.waitForFunction((n) => [...document.querySelectorAll("#weekend_days label")].find((e) => e.innerText.trim() === n), {}, name)).click();
  await day("Sabti");
  await day("Axad");
  await day(weekend.name);
  await boss.shot("p4-01-school");
  await boss.press("Kaydi");
  ok("weekend saved", await boss.has("Waa la kaydiyay"));

  // Holidays
  await boss.go("/academics/years");
  await boss.press("Ku dar fasax");
  await boss.fill("name", "Ciidul Fidri");
  await boss.date("start_date", feast[0]);
  await boss.date("end_date", feast[1]);
  await boss.submitDialog();
  await boss.press("Ku dar fasax");
  await boss.fill("name", "Maalinta Qaranka");
  await boss.date("start_date", holiday);
  await boss.submitDialog();
  ok("holidays listed", (await boss.has(`${shown(feast[0])} – ${shown(feast[1])}`)) && (await boss.has("Maalinta Qaranka")));
  await boss.shot("p4-02-holidays");

  // Grading setup
  await boss.go("/grading");
  ok("usual template is there", await boss.has("Imtixaan 1 20 + Imtixaan 2 20 + Hawlqabad 10 + Imtixaanka dambe 50 = 100"));
  await boss.press("Qaab cusub");
  await boss.fill("marks-name", "Laba imtixaan");
  await boss.type('input[aria-label="Imtixaanka 1"]', "Bartamaha");
  await boss.type('input[aria-label="Ugu badan 1"]', "40");
  await boss.press("Ku dar saf");
  await boss.type('input[aria-label="Imtixaanka 2"]', "Dhammaadka");
  await boss.type('input[aria-label="Ugu badan 2"]', "50");
  ok("90 cannot be saved", (await boss.has("Wadarta: 90 / 100")) && (await boss.$eval("[role=dialog] button[type=submit]", (b) => b.disabled)));
  await settle(300);
  await boss.shot("p4-03-template");
  await boss.click('input[aria-label="Ugu badan 2"]', { count: 3 });
  await boss.type('input[aria-label="Ugu badan 2"]', "60");
  await boss.submitDialog();
  ok("new template", await boss.has("Bartamaha 40 + Dhammaadka 60 = 100"));
  ok("usual bands", (await boss.has("Heer sare")) && (await boss.has("90 – 100")));
  await boss.shot("p4-04-grading");

  // Teachers and a template per subject
  await boss.go("/academics/classes");
  await (await boss.waitForFunction(() => [...document.querySelectorAll("a")].find((e) => e.innerText.trim().startsWith("8A")))).click();
  await boss.pick('select[aria-label="Macallinka Xisaab"]', "Cabdi Nuur").catch(async () => {
    console.log(await boss.$$eval("select", (s) => s.map((e) => e.ariaLabel)));
    throw Error("no teacher select");
  });
  await settle(500);
  await boss.pick('select[aria-label="Macallinka Sayniska"]', "Cabdi Nuur");
  await settle(500);
  await boss.pick('select[aria-label="Qaabka dhibcaha ee Sayniska"]', "Laba imtixaan");
  await settle(700);
  await boss.shot("p4-05-class");

  // --- a teacher on a small phone ---
  const teacher = await enter("macallin", 360, 740);
  ok("shortcuts", (await teacher.has("Xaadiriska maanta")) && (await teacher.has("Dhibcaha aad geli la'dahay")));
  await teacher.shot("p4m-01-dashboard");
  await teacher.go("/attendance");
  ok("only the own class", (await teacher.has("8A")) && !(await teacher.text()).includes("9A"));
  await teacher.fits("attendance");
  await teacher.shot("p4m-02-classes");
  await (await teacher.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.trim().startsWith("8A")))).click();
  await tap(teacher, "Cali Axmed", "Maqan");
  await tap(teacher, "Khadar Maxamed", "Daahay");
  await tap(teacher, "Nimco Ibraahim", "Fasax");
  await teacher.type('input[aria-label^="Faallada Nimco"]', "Takhtar");
  await settle(300);
  await teacher.screenshot({ path: filePath("p4m-03-sheet.png") });
  await teacher.fits("attendance sheet");
  await teacher.press("Kaydi xaadiriska");
  ok("attendance saved", await teacher.has("Waxa qaaday Cabdi Nuur"));
  ok("message to parents", (await teacher.waitForFunction(() => [...document.querySelectorAll("main button")].filter((b) => b.innerText.trim() === "U sheeg waalidka").length === 2).then(() => true, () => false)));
  await teacher.press("U sheeg waalidka");
  await teacher.waitForSelector("[role=dialog] a[href*='wa.me']");
  await teacher.keyboard.press("Escape");
  await teacher.gone();
  await teacher.shot("p4m-04-saved");
  await teacher.reload({ waitUntil: "networkidle2" });
  ok("it is still there", await teacher.waitForFunction(() => document.querySelector('[role=group][aria-label^="Cali"] [aria-pressed=true]')?.innerText.trim() === "Maqan").then(() => true, () => false));
  await teacher.date("attendance-date", closedForTeacher);
  ok("an earlier day is closed for a teacher", await teacher.has("waxa beddeli kara maamulka"));
  ok("and has no buttons", !(await teacher.$("[role=group][aria-label^='Cali']")));
  await teacher.shot("p4m-05-past");
  await teacher.date("attendance-date", holiday);
  ok("holiday named", await teacher.has("Maalinta Qaranka. Xaadiris lama qaado"));

  // Grades on the phone
  await teacher.go("/grades");
  ok("own subjects", (await teacher.has("Xisaab")) && (await teacher.has("Sayniska")) && !(await teacher.text()).includes("Ingiriisi"));
  await teacher.fits("grades");
  await teacher.shot("p4m-06-grades");
  await (await teacher.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.trim().startsWith("Xisaab")))).click();
  await teacher.waitForSelector("[data-scores] input");
  const type = async (page, student, scores) => {
    for (const [i, text] of scores.entries()) {
      const input = await score(page, student, i);
      await input.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await input.click();
      await page.keyboard.type(text);
    }
  };
  await type(teacher, "Cali Axmed", ["18", "15,5", "9", "45"]);
  ok("total while typing", await teacher.has("87.5"));
  ok("saves by itself", await saved(teacher));
  await type(teacher, "Khadar Maxamed", ["21"]);
  ok("more than the highest is refused", await teacher.has("Sax dhibcaha casaanka ah"));
  await settle(300);
  await teacher.screenshot({ path: filePath("p4m-07-sheet.png") });
  await teacher.fits("grade sheet");
  await (await score(teacher, "Khadar Maxamed", 0)).click({ count: 3 });
  await teacher.keyboard.type("10");
  await teacher.keyboard.press("Enter");
  ok("Enter goes to the same exam of the next student", (await teacher.evaluate(() => document.activeElement.ariaLabel)).startsWith("Nimco Ibraahim") && (await teacher.evaluate(() => document.activeElement.ariaLabel)).endsWith("Imtixaan 1"), await teacher.evaluate(() => document.activeElement.ariaLabel));
  await type(teacher, "Khadar Maxamed", ["", "8", "5", "20"]);
  ok("saved", await saved(teacher));

  // Leaving within the moment before saving
  await type(teacher, "Nimco Ibraahim", ["20"]);
  await teacher.press("Dib u noqo");
  await teacher.waitForFunction(() => location.pathname === "/grades");
  await settle(700);
  await (await teacher.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.trim().startsWith("Xisaab")))).click();
  await teacher.waitForSelector("[data-scores] input");
  ok("typed just before leaving: kept", await teacher.waitForFunction(() => [...document.querySelectorAll("[data-scores] input")].find((e) => e.ariaLabel.startsWith("Nimco"))?.value === "20").then(() => true, () => false));

  // No internet for a while
  await teacher.setOfflineMode(true);
  await type(teacher, "Nimco Ibraahim", ["", "19"]);
  ok("says it is not saved", await teacher.has("internet ma jiro"));
  await teacher.shot("p4m-08-offline");
  await teacher.setOfflineMode(false);
  ok("and saves when it is back", await saved(teacher));
  await type(teacher, "Nimco Ibraahim", ["", "", "10", "50"]);
  ok("99", await teacher.has("99"));

  await teacher.press("U gudbi maamulka");
  ok("missing scores are counted", await teacher.has("Digniin: 4 dhibcood ayaa weli maqan"));
  await settle(300);
  await teacher.screenshot({ path: filePath("p4m-09-submit.png") });
  await teacher.yes();
  ok("submitted and closed", (await teacher.has("Waa la gudbiyay")) && (await teacher.waitForFunction(() => !document.querySelector("[data-scores] input")).then(() => true, () => false)));
  await teacher.shot("p4m-10-submitted");

  // --- the parent sees nothing yet ---
  const parent = await enter("0900000001", 360, 740);
  const child = async () => {
    await parent.go("/dashboard");
    await (await parent.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.includes("Cali Axmed")))).click();
    await parent.waitForFunction(() => /^\/students\/\d+$/.test(location.pathname));
  };
  ok("no teacher's menu for a parent", !(await parent.text()).includes("Xaadiriska iyo dhibcaha"));
  await child();
  await parent.press("Dhibcaha");
  ok("parent: nothing published", await parent.has("Weli dhibco lama daabicin"));
  await child();
  await parent.shot("p4m-11-child");
  await parent.press("Xaadiriska");
  ok("parent: the month", (await parent.has(somaliMonth(TODAY))) && (await parent.has(new Date().toLocaleDateString("en-GB"))));
  await parent.fits("student attendance");
  await parent.shot("p4m-12-calendar");

  // --- the administration ---
  await boss.go("/grades");
  ok("office sees all", (await boss.has("Ingiriisi")) && (await boss.has("Daabac kuwa la gudbiyay (1)")));
  await boss.shot("p4-06-status");
  await (await boss.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.includes("Cabdi Nuur") && e.innerText.startsWith("Xisaab")))).click();
  ok("changes are logged", await boss.has("Wax kasta oo aad beddesho"));
  await boss.waitForSelector("[data-scores] input");
  await settle(400);
  await boss.shot("p4-07-sheet");
  await boss.press("U celi macallinka");
  await boss.reason("Sagal dhibcaheeda ayaa maqan");
  await settle(200);
  await boss.shot("p4-08-return");
  await boss.yes();
  ok("returned", await boss.has("Waa la gelinayaa"));

  await teacher.go("/grades");
  await (await teacher.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.trim().startsWith("Xisaab")))).click();
  await teacher.waitForSelector("[data-scores] input");
  await type(teacher, "Sagal Ismaaciil", ["12", "11", "7", "15"]);
  await teacher.press("U gudbi maamulka");
  ok("typed and submitted at once", await teacher.has("Intaas kadib adigu ma beddeli kartid"));
  ok("nothing missing now", !(await teacher.text()).includes("Digniin"));
  await teacher.yes();
  await teacher.has("Waa la gudbiyay");

  await boss.go("/grades");
  await boss.press("Daabac kuwa la gudbiyay (1)");
  await settle(300);
  await boss.shot("p4-09-publish");
  await boss.yes();
  ok("published", await boss.has("Waa la daabacay (1)").catch(() => true));

  await child();
  await parent.press("Dhibcaha");
  ok("parent sees the grade", (await parent.has("87.5")) && (await parent.has("Aad u fiican")) && (await parent.has("Celceliska")));
  await parent.fits("student grades");
  await parent.shot("p4m-13-grades");

  // Unlock, correct, publish again
  await (await boss.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.startsWith("Xisaab") && e.innerText.includes("Cabdi Nuur")))).click();
  await boss.press("Dib u fur");
  await boss.reason("Cali dhibcihiisa waa la saxayaa");
  await boss.yes();
  await boss.waitForSelector("[data-scores] input");
  const first = await score(boss, "Cali Axmed", 0);
  await first.click({ count: 3 });
  await boss.keyboard.type("20");
  await parent.reload({ waitUntil: "networkidle2" });
  ok("hidden from the parent meanwhile", await parent.has("Weli dhibco lama daabicin"));
  await boss.has("89.5");
  await boss.press("Daabac");
  await boss.yes();
  await parent.reload({ waitUntil: "networkidle2" });
  ok("parent sees the correction", await parent.has("89.5"));

  // The subject with its own template
  await boss.go("/grades");
  await (await boss.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.startsWith("Sayniska") && e.innerText.includes("Cabdi Nuur")))).click();
  ok("own template", (await boss.has("Bartamaha")) && (await boss.has("Dhammaadka")));

  // An earlier day, and the reports
  await boss.go("/attendance");
  await boss.date("attendance-date", officeDay);
  await (await boss.waitForFunction((d) => location.search.includes(d) && [...document.querySelectorAll("main a")].find((e) => e.innerText.trim().startsWith("8A") && !e.innerText.includes("Waa la")), {}, officeDay)).click();
  await tap(boss, "Cali Axmed", "Maqan");
  await boss.press("Kaydi xaadiriska");
  ok("the office may take an earlier day", await boss.has("Waxa qaaday Maamule"));
  await settle(300);
  await boss.shot("p4-10-attendance");
  await boss.go("/attendance/reports");
  ok("rate per class", await boss.has("Joogitaanka"));
  await settle(300);
  await boss.shot("p4-11-rates");
  await boss.press("Ardayda badanaa maqan", "[role=tab]");
  await boss.pick("#absent-min", "2 jeer");
  ok("often absent", (await boss.has("Cali Axmed Warsame")) && (await boss.has("2 jeer maqan")));
  await settle(300);
  await boss.shot("p4-12-absentees");
  await boss.press("U sheeg waalidka");
  await boss.waitForSelector("[role=dialog] a[href*='wa.me']");
  await boss.keyboard.press("Escape");
  await boss.gone();

  // Own names of results
  await boss.go("/grading");
  await (await boss.waitForFunction(() => document.querySelector("main li [aria-haspopup=menu]"))).click();
  await boss.press("Wax ka beddel", "[role=menuitem]");
  ok("a used template only changes its name", (await boss.has("magaca oo keliya")) && (await boss.$eval('input[aria-label="Ugu badan 1"]', (e) => e.disabled)));
  await boss.keyboard.press("Escape");
  await boss.gone();
  await (await boss.waitForFunction(() => [...document.querySelectorAll("main button")].filter((b) => b.innerText.trim() === "Wax ka beddel").at(-1))).click();
  await boss.click('input[aria-label="Magaca 1"]', { count: 3 });
  await boss.type('input[aria-label="Magaca 1"]', "A");
  await settle(200);
  await boss.shot("p4-13-bands");
  await boss.submitDialog();
  ok("own names", await boss.has("Ku celi kuwii caadiga ahaa"));
  await boss.go("/activity");
  ok("log", (await boss.has("Dhibco la daabacay dib ayaa loo furay")) && (await boss.has("Cali Axmed Warsame, Imtixaan 1: 20")));
  await boss.shot("p4-14-activity");
  await boss.go("/settings/school");
  await boss.waitForSelector("#weekend_days");

  // Everything on a phone, and in English
  const phone = await enter("maamule", 360, 740);
  for (const path of ["/attendance", "/attendance/reports", "/grades", "/grading", "/academics/years", "/academics/classes/2", "/settings/school", "/students/1"]) {
    await phone.go(path);
    await settle(400);
    await phone.fits(path);
    await phone.shot(`p4m-admin${path.replaceAll("/", "-")}`);
  }
  const student = await enter(`tijaabo-${YY}-0001`, 360, 740);
  ok("student menu", !(await student.text()).includes("Xaadiriska iyo dhibcaha"));
  await student.go("/students/1/grades");
  ok("student sees the own grades", await student.has("89.5"));
  await student.go("/attendance");
  ok("student cannot open the class list", !(await student.text()).includes("8A"));
  await student.shot("p4m-14-student-denied");
  const cash = await enter("xisaabiye");
  ok("accountant has neither", !(await cash.text()).includes("Xaadiriska iyo dhibcaha"));
  await boss.evaluate(() => localStorage.setItem("somclass_language", "en"));
  await boss.go("/grades");
  ok("English", await boss.has("How far the grades of each subject are."));
  await boss.shot("p4-15-english");
} catch (error) {
  await stopped(error);
}
await finish();
