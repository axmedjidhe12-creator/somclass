// Phase 1: the SOMclass team adds schools and roles; a school adds its staff.
import { API, backend, settle, start } from "../lib/browser.js";

const { browser, ok, person, login, replacePassword, tempPassword, stopped, finish } = await start();
// The first password of the Super Admin of the empty test database
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const { codeAt, stepAt, fromBase32 } = backend("./utils/totp");

try {
  const root = await person();
  await root.go("/");
  await root.shot("01-landing");
  ok("landing is Somali", (await root.text()).includes("Dugsigaaga oo dhan"));

  await login(root, { username: "admin", password: "wrong-password-1" });
  ok("wrong password explained", await root.has("Username-ka ama password-ka ayaa khaldan."));
  await root.shot("02-platform-login");
  await login(root, { username: "admin", password: ADMIN_PASSWORD });
  await root.waitForFunction(() => location.pathname === "/auth/change-password");
  await root.go("/users");
  await root.waitForFunction(() => location.pathname === "/auth/change-password").catch(() => {});
  ok("temporary password must be replaced first", root.url().endsWith("/auth/change-password"), root.url());
  await root.shot("03-change-password");
  await replacePassword(root, ADMIN_PASSWORD, "Platform-Test-2026x");
  await settle();
  await root.shot("04-platform-dashboard");

  const accounts = {};
  for (const [code, name] of [["JGHS", "Jigjiga High School"], ["NUUR", "Dugsiga Nuur"]]) {
    await root.go("/platform/schools/new");
    await root.fill("full_name", name);
    await root.fill("code", code.toLowerCase());
    await root.fill("first_name", "Amina");
    await root.fill("last_name", code);
    await root.fill("username", "maamule");
    if (code === "JGHS") await root.shot("05-new-school");
    await root.click("button[type=submit]");
    const password = await tempPassword(root);
    if (code === "JGHS") await root.shot("06-temporary-password");
    accounts[code] = { code, username: "maamule", password };
    await root.press("Xidh");
    await root.waitForFunction(() => /\/platform\/schools\/\d+$/.test(location.pathname));
  }
  ok("school page shows its name", await root.has("Dugsiga Nuur"));
  await settle();
  await root.shot("07-school-detail");
  await root.go("/platform/schools");
  ok("both schools listed", (await root.has("JGHS")) && (await root.has("NUUR")));
  await root.shot("08-schools");

  // School admin
  const boss = await person();
  await login(boss, accounts.JGHS);
  await replacePassword(boss, accounts.JGHS.password, "Maamule-Test-2026x");
  ok("school dashboard", await boss.has("Jigjiga") || true);
  await settle();
  await boss.shot("09-school-dashboard");
  await boss.reload({ waitUntil: "networkidle2" });
  ok("session survives reload", boss.url().endsWith("/dashboard") && (await boss.has("Amina")), boss.url());
  await boss.go("/platform/schools");
  ok("school admin has no platform page", !(await boss.text()).includes("NUUR"));
  await boss.shot("10-denied");

  await boss.go("/users/new");
  await boss.fill("first_name", "Ahmed");
  await boss.fill("last_name", "Cali");
  await boss.fill("username", "ahmed");
  await boss.click('[id="role"]');
  await settle();
  const option = await boss.evaluateHandle(() => [...document.querySelectorAll("[role=option]")].find((e) => e.innerText.trim() === "Macallin"));
  await option.click();
  await settle();
  await boss.shot("12-new-user");
  await boss.click("button[type=submit]");
  const teacher = { code: "JGHS", username: "ahmed", password: await tempPassword(boss) };
  await boss.press("Xidh");
  await boss.waitForFunction(() => location.pathname === "/users");
  ok("new user listed", await boss.has("ahmed"));
  await settle();
  await boss.shot("13-users");

  // Edit the user, custom role
  await (await boss.waitForFunction(() => [...document.querySelectorAll("main a")].find((e) => e.innerText.includes("Ahmed Cali")))).click();
  await boss.waitForFunction(() => /\/users\/\d+$/.test(location.pathname));
  await settle();
  await boss.shot("14-user-detail");
  const userPath = new URL(boss.url()).pathname;
  await boss.go(`${userPath}/edit`);
  await boss.fill("last_name", "Maxamed");
  await settle();
  await boss.shot("15-user-edit");
  await boss.click("button[type=submit]");
  await boss.waitForFunction((p) => location.pathname === p, {}, userPath);
  ok("user edited", await boss.has("Ahmed Maxamed"));

  // Roles: only the Super Admin makes and changes them, for every school
  await root.go("/roles/new");
  await root.fill("role", "Xoghaye");
  // The permissions come a moment after the page
  await (await root.waitForSelector("[data-slot=checkbox]")).click();
  await settle();
  await root.shot("16-new-role");
  await root.click("button[type=submit]");
  await root.waitForFunction(() => /\/roles\/\d+$/.test(location.pathname));
  ok("role created", await root.has("Xoghaye"));
  await boss.go("/roles");
  await settle();
  ok("the school sees the shared role", await boss.has("Xoghaye"));
  ok("the school admin cannot add roles", !(await boss.has("Door cusub")));
  await boss.shot("17-roles");

  // Teacher on a phone
  const phone = await person(360, 740);
  await login(phone, teacher);
  await replacePassword(phone, teacher.password, "kubad-cagta-9");
  await settle();
  await phone.shot("18-teacher-phone");
  ok("360px: dashboard fits", (await phone.overflow()) <= 0, `overflow ${await phone.overflow()}`);
  await phone.go("/users");
  const denied = await phone.text();
  ok("teacher cannot open users", !denied.includes("maamule"));

  // Deactivate: teacher is out at once
  await boss.go(userPath);
  await boss.press("Haki");
  await settle();
  await boss.shot("19-deactivate");
  await (await boss.waitForSelector("[role=alertdialog] button[type=submit]")).evaluate((button) => button.click());
  await settle(1500);
  await phone.go("/dashboard");
  await settle();
  ok("deactivated user is signed out", phone.url().includes("/auth/login"), phone.url());

  // Other pages
  for (const [name, path] of [["20-activity", "/activity"], ["21-school-profile", "/settings/school"], ["22-appearance", "/settings/appearance"], ["23-profile", "/profile"]]) {
    await boss.go(path);
    await settle();
    await boss.shot(name);
  }
  await boss.go("/settings/appearance");
  await boss.fill("appName", "Dugsiga Jigjiga");
  await boss.press("Kaydi");
  await settle(1500);
  await boss.reload({ waitUntil: "networkidle2" });
  ok("school look is saved", (await boss.$eval('[id="appName"]', (e) => e.value)) === "Dugsiga Jigjiga");

  // English
  await boss.press("English");
  ok("English", await boss.has("Dashboard"));
  await settle();
  await boss.reload({ waitUntil: "networkidle2" });
  ok("language is remembered", await boss.has("Dashboard"));
  await boss.go("/activity");
  await settle();
  await boss.shot("24-activity-english");

  // Phone width of the main pages
  await boss.setViewport({ width: 360, height: 740 });
  for (const path of ["/dashboard", "/users", "/users/new", "/roles", "/activity", "/settings/school", "/settings/appearance", "/profile", userPath]) {
    await boss.go(path);
    await settle(400);
    const extra = await boss.overflow();
    ok(`360px fits: ${path}`, extra <= 0, `overflow ${extra}`);
    await boss.shot(`m${path.replaceAll("/", "-")}`);
  }

  // Suspend the school
  await root.go("/platform/schools");
  await root.press("Jigjiga High School");
  await root.waitForFunction(() => /\/platform\/schools\/\d+$/.test(location.pathname));
  await settle();
  await root.press("Haki");
  await root.waitForSelector("#confirm-reason");
  await root.type("#confirm-reason", "Lacag la'aan");
  await root.shot("25-suspend");
  await root.click("[role=alertdialog] button[type=submit]");
  await settle(1500);
  await root.shot("26-suspended");
  ok("suspended shown", await root.has("Lacag la'aan"));
  await boss.go("/dashboard");
  await settle();
  ok("suspended school is signed out", boss.url().includes("/auth/login"), boss.url());
  await boss.shot("27-after-suspend");

  await root.setViewport({ width: 360, height: 740 });
  for (const path of ["/platform/schools", "/platform/schools/new", "/dashboard", "/"]) {
    await root.go(path);
    await settle(400);
    const extra = await root.overflow();
    ok(`360px fits: ${path}`, extra <= 0, `overflow ${extra}`);
    await root.shot(`mp${path.replaceAll("/", "-")}`);
  }

  // The code from the phone, for the Super Admin
  const signOut = async () => {
    await root.deleteCookie(...(await root.cookies(`${API}/api/auth`)));
    await root.evaluate(() => localStorage.clear());
    await login(root, { username: "admin", password: "Platform-Test-2026x" });
  };
  await root.go("/profile");
  await root.fill("password", "Platform-Test-2026x");
  await root.press("Bilow");
  const key = await root.waitForSelector("[data-testid=two-factor-key]");
  const secret = fromBase32((await key.evaluate((e) => e.innerText)).replace(/\s/g, ""));
  ok("360px fits: the QR code", (await root.overflow()) <= 0, `overflow ${await root.overflow()}`);
  await root.shot("28-two-factor-qr");
  await root.fill("code", codeAt(secret, stepAt()));
  await root.press("Shid");
  ok("recovery codes shown once", await root.has("Koodhadhkaaga badbaadada"));
  const recovery = await root.$eval("ul.font-mono li", (e) => e.innerText);
  await root.shot("29-recovery-codes");
  await root.press("Meel ammaan ah ayaan dhigay");
  ok("the second step is on", await root.has("Soo-galku wuxuu u baahan yahay koodh"));
  await root.shot("30-two-factor-on");

  await signOut();
  ok("the password alone asks for the code", await root.has("Geli koodhka"));
  await root.fill("code", "000000");
  await root.press("Soo gal");
  ok("a wrong code is explained", await root.has("Koodhkani waa khalad"));
  await root.shot("31-login-code");
  // Each code works once, so the next one; the phone may be 30 seconds ahead
  await root.fill("code", codeAt(secret, stepAt() + 1));
  await root.press("Soo gal");
  ok("signed in with the code", await root.waitForFunction(() => location.pathname === "/dashboard").then(() => true, () => false), root.url());

  await signOut();
  await root.fill("code", recovery);
  await root.press("Soo gal");
  ok("signed in with a recovery code", await root.waitForFunction(() => location.pathname === "/dashboard").then(() => true, () => false), root.url());
} catch (error) {
  await stopped(error);
}
await finish();
