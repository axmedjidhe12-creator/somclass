# Testing

| What | Where | When | Time |
|------|-------|------|------|
| API tests | `cd backend && npm test` | Every change; CI runs them | about 13 min |
| Browser tests | `cd e2e && npm test` | Before each release; CI runs them | about 15 min |
| Release check | `npm run smoke` on the server | After each release; `release.sh` runs it | seconds |
| Speed test | `npm run perf` on the server | Before the first school, and after big changes | an hour or more |

The API tests need the database `somclass_test` ([getting started](getting-started.md)),
and `MYSQL_BIN` when `mysqldump` is not on the PATH. The speed test is described in
[deployment](deployment.md#speed-test).

`TEST_DB_NAME` (ending in `_test`) runs test files in another database, so parts
can run at the same time, each with its own. Keep `api`, `operations` and
`reports` in one part: they count files in `backend/files`.

## Browser tests

They use SOMclass in Chrome as its people do: the SOMclass team, an office, an
accountant, teachers, parents and students, on a computer and on a 360 px phone.

| Test | Starts from | Covers |
|------|-------------|--------|
| 1 | an empty database | Super Admin, schools, staff, roles, suspending a school, English, the code from the phone |
| 2 | an empty database | years, subjects, classes, students by hand and from Excel, parents, promotion |
| 3 | the test school | fees, invoices, discounts, payments, receipts and their cancelling, reports |
| 4 | the test school | weekend and holidays, attendance, grading templates, grade entry, publishing |
| 5 | the test school | dashboards, report cards and their printing, WhatsApp texts, announcements, export, Ethiopian dates |

Besides what each page shows, they check that every page fits a 360 px screen and
that people do not see what is not theirs.

### Running them

You need Chrome, and `npm install` done in `backend/`, `frontend/` and `e2e/`.

```bash
cd e2e
npm test               # all five
npm test -- 3 4        # only these
npm test -- --shots    # with a picture of each step
```

`run.js` builds the web app, then for each test makes a new database, starts the
API and the web app, runs the test and stops them. Nothing of your own is
touched:

- The database is `DB_NAME` of `backend/.env` with `_e2e` added. It is created
  with the admin user (`DB_ADMIN_USER`, as for migrations) and dropped at the end
  (`--keep` keeps it).
- The API is on port 4191 and the web app on port 5190 (`E2E_API_PORT`,
  `E2E_WEB_PORT`), so your own servers on 4100 and 5180 can keep running.
- Alerts, uploads to R2 and mails are switched off. A logo that test 5 uploads
  lands in `backend/files/uploads/` like any upload on this computer.
- Chrome is found where it is usually installed; elsewhere set `CHROME_PATH`.

The web app is served with the security headers of `deploy/nginx`, so a page that
the Content Security Policy would block on the server fails here too.
`--no-build` uses the web app of the previous run, when only the tests changed.

CI (the `browser` job of `.github/workflows/ci.yml`) runs all five on each pull
request, with MySQL 8 and `DB_NAME=somclass`. When one fails, `e2e/output/` is kept
for 14 days as `browser-test-logs` on the run's page.

The tests count every date from today: the test school's year began four months
ago, and the days for attendance are recent school days. They pass on any day,
also on a weekend day of the school.

### When a test fails

The screen shows each failed check (`FAIL`), or `STOPPED` with the line of the
test where it could not go on. In `e2e/output/<test>/`:

- `log.txt`: every check, and `note` lines with the browser's console errors. Some
  of these are expected: a wrong password gives 401, a page that is denied gives
  403.
- `api.log`: what the API wrote.
- `stopped-*.png`: each open page at the moment it stopped.

### The test school

`e2e/fixtures/school.js` makes `TIJAABO` through the API: an admin, an
accountant (`xisaabiye`), two teachers (`macallin`, `macallin2`), three classes, five
subjects and eleven students. The parent `0900000001` and the student `tijaabo-YY-0001`
can sign in. All accounts have the password in `e2e/fixtures/accounts.js`. It
exists only in the test database.

### Writing a check

A test is a script in `e2e/tests/`. `start()` in `e2e/lib/browser.js` opens Chrome
and returns:

- `person(width, height)`: a person with a browser of their own, and helpers
  such as `go`, `fill`, `press` (a button by its text) and `has` (waits for a
  text).
- `extend(page)` adds the controls of a school: `choose` (a styled select),
  `pick` (a plain select), `date`, `submitDialog`, `confirm`, `menu` (the row
  menu of a list).
- `ok(name, passed)` records a check; `finish()` prints the result.

Wait for what the page will show (`has`, `waitForFunction`) instead of a fixed
pause: on a slow computer a list can come a second later. Add a new test to
`TESTS` in `run.js`.

## Pictures of the user guide

```bash
cd e2e && npm run pictures
```

It makes the demo school (`backend/scripts/demo.js`) in a test database and
takes the pictures of the guide ([frontend](frontend.md)) again, in Somali and in
English, into `frontend/public/guide/`. Look at them, and commit those that
changed. On a Friday, the demo school's day off, it rests on Thursday for the
pictures, so that the teacher's attendance page can be shown.

## Release check

After a release, `npm run smoke` signs in to the demo school `DEMO` as `maamule`
with `SMOKE_PASSWORD`, opens the dashboard, records a payment of 1 ETB, reads
its receipt and cancels the payment. A failure prints `NOT WORKING` and sends an
alert; `release.sh` then goes back to the previous version. Without
`SMOKE_PASSWORD` it only asks `/api/health`. It signs in to `DEMO` and no other
school, because each check leaves a cancelled receipt behind.
