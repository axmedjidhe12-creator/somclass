// Phase 2: a school year, classes, students by hand and from Excel, parents, promotion.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { backend, filePath, settle, start } from "../lib/browser.js";
import { TODAY, YEAR, YY } from "../lib/dates.js";

const { browser, ok, person, extend, login, replacePassword, tempPassword, stopped, finish } = await start();
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const { buildStudentWorkbook } = backend("./utils/studentSheet");
// Last school year and this one, as a school has them in its second year
const Y = Number(TODAY.slice(5, 7)) >= 9 ? YEAR : YEAR - 1;
const LAST = `${Y - 1}/${Y}`;
const THIS = `${Y}/${Y + 1}`;

try {
  const root = extend(await person());
  await login(root, { username: "admin", password: ADMIN_PASSWORD });
  await replacePassword(root, ADMIN_PASSWORD, "Platform-Test-2026x");
  await root.go("/platform/schools/new");
  await root.fill("full_name", "Jigjiga High School");
  await root.fill("code", "jghs");
  await root.fill("first_name", "Amina");
  await root.fill("last_name", "Cali");
  await root.fill("username", "maamule");
  await root.click("button[type=submit]");
  const adminPassword = await tempPassword(root);

  const boss = extend(await person());
  await login(boss, { code: "JGHS", username: "maamule", password: adminPassword });
  await replacePassword(boss, adminPassword, "Maamule-Test-2026x");
  ok("an empty school is told to create a year", await boss.has("Marka hore abuur sannad-dugsiyeed socda."));
  await boss.shot("p2-01-empty-dashboard");

  // Year
  await boss.go("/academics/years");
  const newYear = async (name, start, end) => {
    await boss.press("Sannad cusub");
    await boss.fill("name", name);
    await boss.date("start_date", start);
    await boss.date("end_date", end);
    if (name === LAST) await boss.shot("p2-02-new-year");
    await boss.submitDialog();
    ok(`year ${name} listed`, await boss.has(name));
  };
  await newYear(LAST, `${Y - 1}-09-01`, `${Y}-06-30`);
  ok("first year is active, with two terms", (await boss.has("Socda")) && (await boss.has("Teeramka 2")));

  // Teacher
  await boss.go("/users/new");
  await boss.fill("first_name", "Ahmed");
  await boss.fill("last_name", "Macallin");
  await boss.fill("username", "ahmed");
  await boss.choose("role", "Macallin");
  await boss.click("button[type=submit]");
  const teacher = { code: "JGHS", username: "ahmed", password: await tempPassword(boss) };
  await boss.press("Xidh");

  // Subjects and classes
  await boss.go("/academics/subjects");
  for (const [name, code] of [["Xisaab", "xis"], ["Af-Soomaali", "som"]]) {
    await boss.press("Maaddo cusub");
    await boss.fill("name", name);
    await boss.fill("code", code);
    await boss.submitDialog();
    ok(`subject ${name}`, await boss.has(name));
  }
  await boss.go("/academics/classes");
  for (const [grade, section] of [["Fasalka 8aad", "A"], ["Fasalka 9aad", "A"]]) {
    await boss.press("Fasal cusub");
    await boss.choose("grade_level", grade);
    await boss.fill("section", section);
    if (grade.includes("8")) {
      await boss.choose("class_teacher_id", "Ahmed Macallin");
      await boss.shot("p2-03-new-class");
    }
    await boss.submitDialog();
  }
  ok("classes listed", (await boss.has("8A")) && (await boss.has("9A")));
  await boss.shot("p2-04-classes");
  await boss.press("8A", "td a");
  await boss.press("Maaddooyin ku dar");
  await boss.waitForSelector("[role=dialog] [data-slot=checkbox]");
  for (const box of await boss.$$("[role=dialog] [data-slot=checkbox]")) await box.click();
  await boss.press("Kaydi");
  await boss.waitForFunction(() => !document.querySelector("[role=dialog]"));
  await boss.pick('select[aria-label="Macallinka Xisaab"]', "Ahmed");
  ok("teacher assigned", await boss.has("Waa la kaydiyay"));
  await boss.shot("p2-05-class");

  // One student by hand, with a photo-less form and a parent
  await boss.go("/students/new");
  await boss.fill("full_name", "Hodan Axmed Cali");
  await boss.press("Dheddig", "label");
  await boss.choose("class_id", "8A");
  await boss.fill("parent_phone", "915123456");
  await boss.fill("parent_name", "Axmed Cali");
  await boss.shot("p2-06-new-student");
  await boss.click("button[type=submit]");
  await boss.waitForFunction(() => /\/students\/\d+$/.test(location.pathname));
  ok("student page: number, class, parent",
    (await boss.has(`JGHS-${YY}-0001`)) && (await boss.has("8A")) && (await boss.has("+251915123456")));
  const hodan = new URL(boss.url()).pathname;
  await settle(500);
  await boss.shot("p2-07-student");

  // Import: first a wrong file, then the right one
  await boss.go("/students/import");
  const names = ["Faadumo Nuur", "Cabdi Nuur", "Sahra Xasan", "Maxamed Faarax", "Khadra Cumar"];
  const rows = names.map((full_name, n) => ({
    full_name, gender: n % 2 ? "male" : "female", date_of_birth: "2012-04-0" + (n + 1), class: "8A",
    parent_name: n < 2 ? "Nuur Jaamac" : `Waalid ${n}`, parent_phone: n < 2 ? "0915222000" : `091522200${n}`, relationship: "father",
  }));
  writeFileSync(filePath("wrong.xlsx"), await buildStudentWorkbook([{ ...rows[0], class: "7Z", gender: "x" }, ...rows.slice(1)], "so"));
  writeFileSync(filePath("right.xlsx"), await buildStudentWorkbook(rows, "so"));
  const upload = async (name) => (await boss.waitForSelector("input[type=file]")).uploadFile(filePath(name));
  await upload("wrong.xlsx");
  ok("import shows the wrong rows", (await boss.has("1 saf oo ka mid ah 5 ayaa khalad leh")) && (await boss.has("sannadka socda fasalkan ma laha")));
  ok("wrong list cannot be stored", await boss.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.innerText.includes("Kaydi 5 arday")).disabled));
  await boss.shot("p2-08-import-errors");
  await upload("right.xlsx");
  ok("correct list is ready", await boss.has("5 arday waa diyaar."));
  await boss.shot("p2-09-import-ready");
  await boss.press("Kaydi 5 arday");
  ok("list stored", await boss.has("5 arday iyo 4 waalid oo cusub ayaa la diiwaangeliyay."));
  await boss.shot("p2-10-import-done");

  // Downloads
  const saved = filePath("downloads");
  rmSync(saved, { recursive: true, force: true });
  await boss.browserContext().setDownloadBehavior?.({ policy: "allow", downloadPath: saved });
  const client = await browser.target().createCDPSession();
  await client.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: saved, browserContextId: boss.browserContext().id });
  const arrives = async (name) => {
    for (let i = 0; i < 60; i++, await settle(250)) if (existsSync(join(saved, name))) return true;
    return false;
  };
  await boss.go("/students");
  await boss.press("Soo deji Excel");
  ok("list exported to a file", await arrives("somclass-students.xlsx"));

  // Search and filter
  await boss.type('input[type=search]', "nuur");
  ok("search", await boss.waitForFunction(() => document.querySelectorAll("tbody tr").length === 2).then(() => true, () => false));
  await boss.shot("p2-11-students");

  // Parent login
  await boss.go("/parents");
  await boss.press("Axmed Cali", "td a");
  await boss.press("Akoon u samee");
  await boss.waitForSelector("[role=alertdialog]");
  await boss.evaluate(() => document.querySelector("[role=alertdialog] button[type=submit]").click());
  const parentPassword = await tempPassword(boss);
  const link = await boss.$eval("[role=dialog] a[href*='wa.me']", (a) => a.href);
  ok("WhatsApp link has the number and the password", link.startsWith("https://wa.me/251915123456?") && decodeURIComponent(link).includes(parentPassword), link);
  await boss.shot("p2-12-parent-login");
  await boss.press("Xidh");

  // The parent, on a phone
  const parent = extend(await person(360, 740));
  await login(parent, { code: "JGHS", username: "0915123456", password: parentPassword });
  await replacePassword(parent, parentPassword, "waalid-cusub-1");
  ok("parent sees the child", await parent.has("Hodan Axmed Cali"));
  await parent.shot("p2-13-parent-phone");
  await parent.go("/students");
  ok("parent: only own children", (await parent.has("Carruurtayda")) && !(await parent.text()).includes("Faadumo"));
  const stranger = `/students/${Number(hodan.split("/").pop()) + 1}`;
  await parent.go(stranger);
  ok("parent: another child does not exist", await parent.has("Lama helin."));
  for (const path of ["/students", hodan, "/dashboard"]) {
    await parent.go(path);
    await settle(300);
    ok(`360px fits (parent): ${path}`, (await parent.overflow()) <= 0, `overflow ${await parent.overflow()}`);
  }
  await parent.go(hodan);
  ok("parent cannot edit", !(await parent.text()).includes("Wax ka beddel"));

  // Teacher
  const phone = extend(await person(360, 740));
  await login(phone, teacher);
  await replacePassword(phone, teacher.password, "kubad-cagta-9");
  ok("teacher sees only their class", (await phone.has("8A")) && !(await phone.text()).includes("9A"));
  await phone.shot("p2-14-teacher-phone");

  // Change class and status
  await boss.go(hodan);
  await settle(500);
  await boss.press("Beddel fasalka");
  await boss.click('[id="class_id"]');
  await boss.press("9A (0)", "[role=option]");
  await boss.waitForFunction(() => ![...document.querySelectorAll("[role=option]")].some((e) => e.offsetParent));
  await boss.submitDialog();
  ok("class changed, history kept", await boss.waitForFunction(() => document.body.innerText.includes("Ka baxay") && document.body.innerText.includes("9A")).then(() => true, () => false));
  await boss.shot("p2-15-history");

  // New year, copy, activate, promote
  await boss.go("/academics/years");
  await newYear(THIS, `${Y}-09-01`, `${Y + 1}-06-30`);
  await boss.menu(THIS, "Fasallada sannad kale ka koobi");
  await boss.choose("from_year_id", `${LAST} (2 fasal)`);
  await boss.submitDialog();
  await boss.press("Ka dhig sannadka socda");
  await boss.confirm();
  await settle(800);
  await boss.shot("p2-16-years");

  await boss.go("/academics/promotion");
  await boss.pick("#from-class", "8A");
  await boss.waitForSelector("#to-class");
  ok("next class is suggested", await boss.$eval("#to-class", (e) => e.selectedOptions[0].innerText.startsWith("9A")));
  await boss.pick('select[aria-label="Go\'aanka Cabdi Nuur"]', "Wuu ku celinayaa");
  await boss.shot("p2-17-promotion");
  await boss.press("Gudbi 5 arday");
  await boss.confirm();
  ok("everyone was moved", await boss.has("Fasalkan arday gudbin sugaysa kuma jirto."));
  await boss.go("/academics/classes");
  ok("new classes are filled", await boss.waitForFunction(() => {
    const cells = [...document.querySelectorAll("tbody tr")].map((r) => [...r.cells].map((c) => c.innerText.trim()));
    return cells.some((c) => c[0] === "8A" && c[3] === "1") && cells.some((c) => c[0] === "9A" && c[3] === "4");
  }).then(() => true, () => false));
  await boss.go("/dashboard");
  await settle(500);
  await boss.shot("p2-18-dashboard");
  await boss.go("/activity");
  ok("activity names the second class", await boss.evaluate(() => document.body.innerText.includes("Fasal ayaa la abuuray: 9A")));
  ok("activity names things", (await boss.has("Arday ayaa sannadka cusub loo gudbiyay: 8A")) && (await boss.has("Arday ayaa Excel laga soo geliyay")));
  await boss.shot("p2-19-activity");

  // Every page on a phone, and in English
  await boss.setViewport({ width: 360, height: 740 });
  for (const path of ["/dashboard", "/students", "/students/new", hodan, `${hodan}/edit`, "/students/import", "/parents", "/parents/1", "/academics/years", "/academics/classes", "/academics/classes/1", "/academics/subjects", "/academics/promotion", "/activity"]) {
    await boss.go(path);
    await settle(300);
    const extra = await boss.overflow();
    ok(`360px fits: ${path}`, extra <= 0, `overflow ${extra}`);
    await boss.shot(`p2m${path.replaceAll("/", "-")}`);
  }
  await boss.go("/dashboard");
  await boss.evaluate(() => [...document.querySelectorAll("button")].find((b) => /^(English|EN)$/.test(b.innerText.trim()))?.click());
  await settle(800);
  await boss.setViewport({ width: 1280, height: 850 });
  await boss.go(hodan);
  ok("English", await boss.has("Class history"));
  await boss.shot("p2-20-english");
} catch (error) {
  await stopped(error);
}
await finish();
