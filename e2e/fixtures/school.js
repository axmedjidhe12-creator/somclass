// The school TIJAABO that the tests of phases 3 to 5 start from: staff, a school
// year that holds today, five subjects, three classes, eleven students of eight
// families, and accounts for a parent and a student. All through the API.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { SCHOOL_YEAR } from "../lib/dates.js";
import { CODE, PASSWORD } from "./accounts.js";

const backend = createRequire(new URL("../../backend/package.json", import.meta.url));

const { env } = backend("./config/env");
if (!env.DB_NAME.endsWith("_e2e")) throw new Error(`Not a test database: ${env.DB_NAME}`);
backend("./utils/logger").info = () => {};
const app = backend("./app");
const db = backend("./database");
const Client = backend("./models/Client");
const User = backend("./models/User");
const { ROLE_IDS } = backend("./seeds/roles");
const { hashPassword } = backend("./utils/passwordPolicy");

const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const api = async (method, path, token, body) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: env.CORS_ORIGIN[0],
      "X-Requested-With": "XMLHttpRequest",
      "Idempotency-Key": randomUUID(),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(data)}`);
  return data;
};
const login = async (identifier, password = PASSWORD) =>
  (await api("POST", "/api/auth/login", null, { schoolCode: CODE, identifier, password })).accessToken;
// A new account starts with a temporary password: replace it as its owner would
const settle = async (identifier, temporary) => {
  const token = await login(identifier, temporary);
  await api("POST", "/api/auth/change-password", token, { currentPassword: temporary, newPassword: PASSWORD });
};

try {
  const school = await db.transaction(async (transaction) => {
    const made = await Client.create(
      { code: CODE, full_name: "Dugsiga Tijaabada", motto: "Xog tijaabo ah", address: "Jigjiga", country_code: "+251", currency: "ETB" },
      { transaction });
    await User.create(
      { first_name: "Maamule", last_name: "Tijaabo", username: "maamule", password: await hashPassword(PASSWORD), role_id: ROLE_IDS.school_admin, record_client_id: made.id, must_change_password: false },
      { transaction });
    return made;
  });
  const admin = await login("maamule");
  const post = (path, body) => api("POST", path, admin, body);

  const teachers = [];
  for (const [username, first_name, last_name, gender] of [["macallin", "Cabdi", "Nuur", "Male"], ["macallin2", "Sahra", "Maxamed", "Female"]]) {
    const made = await post("/api/users", { username, first_name, last_name, gender, role: ROLE_IDS.teacher });
    await settle(username, made.temporaryPassword);
    teachers.push(made.id);
  }
  const accountant = await post("/api/users", { username: "xisaabiye", first_name: "Maryan", last_name: "Cusmaan", gender: "Female", role: ROLE_IDS.accountant });
  await settle("xisaabiye", accountant.temporaryPassword);

  const { name, start, end, terms } = SCHOOL_YEAR;
  const year = await post("/api/academic-years", { name, start_date: start, end_date: end, terms });
  const subjects = [];
  for (const [code, subject] of [["SOM", "Af-Soomaali"], ["ENG", "Ingiriisi"], ["XIS", "Xisaab"], ["SAY", "Sayniska"], ["TAR", "Tarbiyo"]])
    subjects.push((await post("/api/subjects", { code, name: subject })).id);
  const classes = [];
  for (const [grade_level, teacher] of [[4, 1], [8, 0], [9, 1]]) {
    const made = await post("/api/classes", { academic_year_id: year.id, grade_level, section: "A", capacity: 40, class_teacher_id: teachers[teacher] });
    await post(`/api/classes/${made.id}/subjects`, { subject_ids: subjects });
    classes.push(made.id);
  }

  // [father, children as [name, gender, class index, birth year]]; siblings share a phone.
  const families = [
    ["Axmed Warsame Cali", [["Cali", "male", 1, 2012], ["Hodan", "female", 0, 2016]]],
    ["Maxamed Faarax Jaamac", [["Khadar", "male", 1, 2012], ["Ayaan", "female", 2, 2011]]],
    ["Ibraahim Cumar Xasan", [["Nimco", "female", 1, 2013], ["Yuusuf", "male", 0, 2016]]],
    ["Cabdullaahi Yuusuf Guuleed", [["Faadumo", "female", 2, 2011]]],
    ["Xasan Muuse Diiriye", [["Liibaan", "male", 0, 2017]]],
    ["Ismaaciil Aadan Rooble", [["Sagal", "female", 1, 2012]]],
    ["Cismaan Daahir Abokor", [["Mustafe", "male", 2, 2010]]],
    ["Saleebaan Cige Faarax", [["Hibaaq", "female", null, 2014]]],
  ];
  let first;
  for (const [n, [father, children]] of families.entries()) {
    for (const [child, gender, k, born] of children) {
      const student = await post("/api/students", {
        full_name: `${child} ${father.split(" ").slice(0, 2).join(" ")}`, gender, admission_date: start, date_of_birth: `${born}-03-1${n + 1}`,
        class_id: k === null ? null : classes[k], parent_name: father, parent_phone: `090000000${n + 1}`, relationship: "father",
      });
      first ??= student;
    }
  }
  // Students join a class today; these were there from the first day of the year
  await db.query("UPDATE Enrollments SET start_date = :start WHERE record_client_id = :school", { replacements: { start, school: school.id } });

  const { parents } = await api("GET", `/api/students/${first.id}`, admin);
  const parent = await post(`/api/parents/${parents[0].id}/login`);
  await settle("0900000001", parent.temporaryPassword);
  const student = await post(`/api/students/${first.id}/login`);
  await settle(student.username, student.temporaryPassword);
  console.log(`School ${CODE}: ${name}, staff, 3 classes, 11 students; parent 0900000001, student ${student.username}`);
} finally {
  server.close();
  await db.close();
}
