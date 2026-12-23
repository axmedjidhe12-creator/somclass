// Makes the school "DEMO" with invented people, to show SOMclass to schools.
// It goes through the API, so it follows the same rules as a real school.
const http = require('http');
const { randomUUID } = require('crypto');
const { env } = require('../config/env');
const logger = require('../utils/logger');

logger.info = () => {};

const app = require('../app');
const db = require('../database');
const Client = require('../models/Client');
const User = require('../models/User');
const { ROLE_IDS } = require('../seeds/roles');
const { today } = require('../utils/academicHelpers');
const { hashPassword, temporaryPassword } = require('../utils/passwordPolicy');

const CODE = 'DEMO';
const SUBJECTS = [['SOM', 'Af-Soomaali'], ['ENG', 'Ingiriisi'], ['XIS', 'Xisaab'], ['SAY', 'Sayniska'], ['TAR', 'Tarbiyo Islaami']];
const GRADES = [4, 8, 9];
const BOYS = ['Cali', 'Khadar', 'Yuusuf', 'Liibaan', 'Mustafe', 'Cabdiraxmaan', 'Bilaal', 'Zakariye', 'Saalax'];
const GIRLS = ['Hodan', 'Ayaan', 'Nimco', 'Faadumo', 'Sagal', 'Hibaaq', 'Ifrax', 'Deeqa', 'Ruqiya'];
const FATHERS = [
  'Axmed Warsame Cali', 'Maxamed Faarax Jaamac', 'Ibraahim Cumar Xasan', 'Cabdullaahi Yuusuf Guuleed',
  'Xasan Muuse Diiriye', 'Ismaaciil Aadan Rooble', 'Cismaan Daahir Abokor', 'Saleebaan Cige Faarax',
  'Cabdi Maxamuud Nuur', 'Xuseen Bashiir Cawaale', 'Daa\'uud Ciise Geeddi', 'Mahad Sheekh Nuur',
  'Jaamac Cabdi Xirsi', 'Siciid Maxamed Weheliye', 'Barre Axmed Samatar', 'Cawil Muxumed Faarax',
  'Faysal Cumar Barkhad', 'Kaamil Xasan Ducaale',
];

const day = (date) => date.toISOString().slice(0, 10);
const shift = (date, days) => day(new Date(Date.parse(date) + days * 86_400_000));

async function main() {
  if (await Client.count({ where: { code: CODE } })) throw new Error(`The school ${CODE} is already there.`);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  let token;
  const call = async (method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: env.CORS_ORIGIN[0],
        'X-Requested-With': 'XMLHttpRequest',
        'Idempotency-Key': randomUUID(),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(data)}`);
    return data;
  };
  const post = (path, body) => call('POST', path, body);

  const password = temporaryPassword();
  const school = await Client.create({
    code: CODE, full_name: 'Dugsiga Tusaalaha', motto: 'Xogtan waa tusaale', address: 'Jigjiga', country_code: '+251', currency: 'ETB',
  });
  try {
    //#region people and classes
    await User.create({
      first_name: 'Maxamed', last_name: 'Cabdi', username: 'maamule', password: await hashPassword(password),
      role_id: ROLE_IDS.school_admin, record_client_id: school.id, must_change_password: false,
    });
    ({ accessToken: token } = await post('/auth/login', { schoolCode: CODE, identifier: 'maamule', password }));

    await call('PATCH', '/school', { weekend_days: [5] });

    const staff = (username, first_name, last_name, gender, role) =>
      post('/users', { username, first_name, last_name, gender, role: ROLE_IDS[role] });
    await staff('xisaabiye', 'Maryan', 'Cusmaan', 'Female', 'accountant');
    const teachers = [
      (await staff('macallin', 'Cabdi', 'Nuur', 'Male', 'teacher')).id,
      (await staff('macallin2', 'Sahra', 'Maxamed', 'Female', 'teacher')).id,
    ];

    const now = new Date(today());
    const startYear = now.getUTCFullYear() - (now.getUTCMonth() < 8 ? 1 : 0);
    const end = `${startYear + 1}-06-30`;
    const current = day(now) < end ? day(now) : end;
    const year = await post('/academic-years', {
      name: `${startYear}/${startYear + 1}`, start_date: `${startYear}-09-01`, end_date: end,
      terms: [
        { name: 'Teeramka 1', start_date: `${startYear}-09-01`, end_date: `${startYear + 1}-01-31` },
        { name: 'Teeramka 2', start_date: `${startYear + 1}-02-01`, end_date: end },
      ],
    });
    const subject_ids = [];
    for (const [code, name] of SUBJECTS) subject_ids.push((await post('/subjects', { code, name })).id);

    const classes = [];
    for (const [i, grade_level] of GRADES.entries()) {
      const made = await post('/classes', {
        academic_year_id: year.id, grade_level, section: 'A', capacity: 40, class_teacher_id: teachers[i % 2],
      });
      await post(`/classes/${made.id}/subjects`, { subject_ids });
      const { class_subjects: taught } = await call('GET', `/classes/${made.id}`);
      for (const [s, { id }] of taught.entries()) {
        await call('PATCH', `/class-subjects/${id}`, { teacher_id: teachers[(i + s) % 2] });
      }
      classes.push(made.id);
    }

    // Two children in every family, a boy and a girl in different classes
    const students = [];
    for (let n = 0; n < FATHERS.length * 2; n++) {
      const father = n % FATHERS.length;
      const girl = (n + Math.floor(n / FATHERS.length)) % 2 === 1;
      const place = (n + Math.floor(n / FATHERS.length)) % classes.length;
      const first = (girl ? GIRLS : BOYS)[Math.floor(n / 2) % 9];
      students.push({
        place,
        ...(await post('/students', {
          full_name: `${first} ${FATHERS[father].split(' ').slice(0, 2).join(' ')}`,
          gender: girl ? 'female' : 'male',
          admission_date: `${startYear}-09-01`,
          date_of_birth: `${startYear - GRADES[place] - 6}-03-${String((n % 27) + 1).padStart(2, '0')}`,
          class_id: classes[place],
          parent_name: FATHERS[father],
          parent_phone: `0900000${String(father + 1).padStart(3, '0')}`,
          relationship: 'father',
        })),
      });
    }
    // Everyone was admitted on the first day, not today
    await db.query('UPDATE Enrollments SET start_date = ? WHERE record_client_id = ?', {
      replacements: [`${startYear}-09-01`, school.id],
    });
    const { parents } = await call('GET', `/students/${students[0].id}`);
    await post(`/parents/${parents[0].id}/login`);
    const { username: studentLogin } = await post(`/students/${students[0].id}/login`);
    await User.update(
      { password: await hashPassword(password), must_change_password: false },
      { where: { record_client_id: school.id } }
    );
    //#endregion

    //#region attendance of the last ten school days; today one class is left for the teacher to try
    let date = current;
    for (let taken = 0; taken < 10 && date >= `${startYear}-09-01`; date = shift(date, -1)) {
      if (new Date(date).getUTCDay() === 5) continue;
      taken++;
      for (const [place, class_id] of classes.entries()) {
        if (date === today() && place === 0) continue;
        const records = students
          .filter((student) => student.place === place)
          .map(({ id }, i) => ({
            student_id: id,
            status: i === 1 && taken < 6 ? 'absent' : (i * 5 + taken) % 13 === 0 ? 'late' : (i * 7 + taken) % 17 === 0 ? 'excused' : 'present',
          }));
        await call('PUT', '/attendance', { class_id, date, records });
      }
    }
    //#endregion

    //#region fees: some paid everything, some a part, some nothing; the first family owes
    const price = 1500;
    await post('/fees/items', { academic_year_id: year.id, name: 'Waxbarasho', amount: String(price), frequency: 'monthly', class_ids: classes });
    await post('/fees/billing-periods/generate', { academic_year_id: year.id, type: 'month' });
    const months = (await call('GET', `/fees/billing-periods?yearId=${year.id}`)).filter((period) => period.start_date <= current);
    for (const { id } of months) await post('/fees/invoices/generate', { billing_period_id: id });
    for (const [i, { id }] of students.entries()) {
      const amount = [0.5, 1, 1, 0.75, 1, 0][i % 6] * price * months.length;
      if (!amount) continue;
      const paid_on = i % 4 ? shift(current, -(i % 20)) : current;
      await post('/fees/payments', {
        student_id: id, amount: String(Math.round(amount)), method: i % 3 ? 'cash' : 'bank', reference: i % 3 ? null : `TT${1000 + i}`,
        paid_on: paid_on < `${startYear}-09-01` ? current : paid_on,
      });
    }
    //#endregion

    //#region grades: one class published, one waiting, one not started
    const { terms } = (await call('GET', '/academic-years')).find(({ id }) => id === year.id);
    const term = terms.find(({ start_date, end_date }) => start_date <= current && current <= end_date) ?? terms[0];
    for (const place of [1, 2]) {
      const { class_subjects: sheets } = await call('GET', `/classes/${classes[place]}`);
      for (const [s, { id: class_subject_id }] of sheets.entries()) {
        const about = { class_subject_id, term_id: term.id };
        const sheet = await call('GET', `/grades/sheet?classSubjectId=${class_subject_id}&termId=${term.id}`);
        const scores = sheet.students.flatMap(({ id: student_id }, i) =>
          sheet.components.map(({ id: component_id, max_mark }, c) => ({
            student_id, component_id,
            score: Math.round(max_mark * (0.45 + ((i * 11 + s * 5 + c * 3) % 50) / 100) * 2) / 2,
          }))
        );
        await call('PUT', '/grades/sheet', { ...about, scores });
        await post('/grades/submit', { ...about, confirm_missing: true });
      }
    }
    await post(`/terms/${term.id}/publish`, { class_id: classes[1] });
    for (const { id } of students.filter(({ place }) => place === 1).slice(0, 4)) {
      await call('PUT', `/report-comments/${id}?termId=${term.id}`, {
        class_teacher_comment: 'Waa arday dadaal badan. Ha sii wado.',
        director_comment: 'Waan ku faraxsanahay natiijadan.',
      });
    }
    await post('/announcements', { title: 'Shirka waalidiinta', body: 'Waalidiinta sharafta leh, shirku wuxuu dhacayaa Khamiista 9:00 subaxnimo.', audience: 'all' });
    //#endregion

    console.log(`School code  ${CODE}\nPassword     ${password}  (for every account)`);
    console.log(`Accounts     maamule, xisaabiye, macallin, macallin2, 0900000001 (parent), ${studentLogin} (student)`);
  } catch (err) {
    // Out of the way, so that the next run can start again
    await school.update({ code: `${CODE}${school.id}`, status: 'suspended' });
    throw err;
  } finally {
    server.close();
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
