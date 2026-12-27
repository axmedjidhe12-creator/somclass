# Backend

Node.js + Express 5 API with Sequelize ORM and MySQL.

**Entry point:** `backend/server.js`  
**Default port:** `4100` (from `.env`)

---

## Project structure

```
backend/
├── server.js              # Checks the database, then listens
├── app.js                 # Express app: middleware and routes
├── config/env.js          # Validated environment variables
├── database.js            # Sequelize instance (MySQL)
├── package.json
├── .env                   # Secrets (use .env.example as template)
├── controllers/           # Route handlers
│   ├── auth/              # Login, refresh, logout, change password, second step
│   ├── MediaController.js # Photos and logos, by a link that expires
│   ├── SchoolController.js # All schools (platform) and the own school
│   ├── UserController.js
│   ├── RoleController.js
│   ├── AuditController.js
│   ├── DashboardController.js
│   ├── BrandingController.js
│   └── NotificationController.js
├── models/                # Sequelize models; associations.js links them
├── middlewares/
│   ├── verifyJWT.js       # Token, user and school → req.user, req.tenant
│   ├── verifyRoles.js     # Permission string checks
│   ├── authLimits.js      # Failed logins per address
│   ├── requireAccountReady.js # Blocks temporary passwords, asks for the second step
│   ├── acceptFile.js      # The one uploaded file of a route
│   ├── requestId.js       # X-Request-Id and request log
│   ├── corsOptions.js     # CORS
│   └── errorHandler.js
├── migrations/            # Versioned schema changes
├── seeds/                 # Roles, permissions, first admin
├── scripts/               # db:migrate, db:seed
├── roles/                 # Permissions required by each route
├── modules/school.js      # SOMclass features: associations and routes
├── tests/                 # npm test
└── utils/
    ├── tenantScope.js     # scoped(Model, schoolId)
    ├── validate.js        # zod fields and parse()
    ├── errors.js          # fail(CODE): error codes the app translates
    ├── audit.js           # audit(req, ...)
    ├── accessHelpers.js   # Who may touch which user and role
    └── sessionHelpers.js  # Session answer and refresh tokens
```

---

## Running the server

```bash
cd backend
npm install
cp .env.example .env
npm run dev    # nodemon
# or
npm start      # node server.js
```

---

## Environment variables

See `backend/.env.example` for the full list with notes. `config/env.js`
validates them at startup. Application code reads `env`, not `process.env`.

---

## Route mounting order

Routes are registered in layers in `app.js`:

### Public (no JWT)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/uploads/users/profile/:filename?expires=…&signature=…` | A photo or logo, by a link the API gave |
| POST | `/api/auth/login`, `/api/auth/platform/login` | Sign in to a school, or to the platform |
| POST | `/api/auth/refresh`, `/api/auth/logout` | By refresh cookie |
| GET | `/api/branding/public` | SOMclass's own look |
| GET | `/api/health` | For the uptime monitor; also checks the database |
| POST | `/api/client-errors` | A crash of the web app; 10 a minute per address |

### Protected

Applied after `verifyJWT` and `requireAccountReady`:

| Prefix | Controller | Notes |
|--------|------------|-------|
| `/api/auth/me`, `/api/auth/change-password` | AuthController | The caller |
| `/api/auth/two-factor` | TwoFactorController | Platform accounts: the code from the phone |
| `/api/users` | UserController | Create, edit, activate, deactivate, reset password; `/profile` for the caller |
| `/api/roles` | RoleController | CRUD + grouped permissions |
| `/api/platform/schools` | SchoolController | Super Admin: create, edit, suspend, reactivate, enter |
| `/api/school` | SchoolController | The caller's own school profile |
| `/api/audit` | AuditController | Activity log, read only |
| `/api/branding` | BrandingController | GET/PUT per-tenant branding |
| `/api/notifications` | NotificationController | User notifications |
| `/api/dashboard` | DashboardController | Role-aware overview |
| `/api/academic-years`, `/api/terms` | AcademicYearController | Years, terms, activate, copy classes |
| `/api/classes`, `/api/class-subjects` | ClassController | Classes, their subjects and teachers |
| `/api/subjects` | SubjectController | Subjects of the school |
| `/api/students` | StudentController | Students, class change, status, login, parents, export |
| `/api/parents` | ParentController | Parents and their login |
| `/api/imports`, `/api/promotions` | StudentBatchController | Excel import, yearly promotion |
| `/api/fees/billing-periods`, `/items`, `/discounts` | FeeSetupController | What is charged, when, and who pays less |
| `/api/fees/invoices` | InvoiceController | Preview, generate, undo, void, restore |
| `/api/fees/payments` | PaymentController | Record, receipt, cancel |
| `/api/fees/outstanding`, `/reports` | FeeReportController | Who owes, daily, by period, by class, Excel |
| `/api/attendance`, `/api/holidays` | AttendanceController | One class on one day, reports, holidays |
| `/api/grading` | GradingController | Templates and the names of results |
| `/api/grades`, `/api/terms/:id/publish` | GradeController | State of all sheets, one sheet, submit, return, unlock, publish |
| `/api/students/:id/attendance`, `/grades` | StudentController | One student, also for the family |
| `/api/report-cards`, `/report-comments`, `/reports/class-analysis` | ReportCardController | Cards of a class or a student, comments, averages per subject |
| `/api/messages` | MessageController | Message texts, one prepared message, the log |
| `/api/announcements` | AnnouncementController | Notices for everyone, staff, parents or one class |
| `/api/school/logo`, `/export/:dataset` | SchoolController | Logo; the school's own data as Excel |

---

## Controllers pattern

Controllers export an Express `Router`:

```js
const express = require('express');
const route = express.Router();
const verifyRoles = require('../middlewares/verifyRoles');
const { scoped } = require('../utils/tenantScope');

route.get('/', verifyRoles(['View Users']), async (req, res) => {
  res.json(await scoped(User, req.tenant.clientId).findAll());
});

module.exports = route;
```

- Validate input with `parse(schema, req.body)`: unknown keys are dropped.
- Refuse with `throw fail('CODE')`. The app shows `errors.CODE` from `i18n/`.
- Record important actions with `audit(req, { action, entity, entityId, ... })`.
- Every route must declare a permission, or `verifyRoles.anyUser` when it only
  concerns the caller. A test fails otherwise.

---

## Multi-tenancy

Every school-owned row has `record_client_id`. `verifyJWT` sets
`req.tenant = { clientId, school, entered, platformAdmin }` from the database.
Query school-owned tables only through `scoped(Model, clientId)`, which adds the
school to every read and write and cannot be overridden.

The Super Admin belongs to client 1 (the platform) and holds every permission
except the parent's and student's own (`self.children.view`, `self.records.view`).
Where they apply depends on where the caller works (`permissionsIn` in
`utils/sessionHelpers.js`):

- **On the platform** only `PLATFORM_SCOPE` applies: users, roles, schools and the
  platform audit log. `req.tenant.platformAdmin` is true.
- **Inside a school**: `POST /api/platform/schools/:id/enter` records
  `school.enter` in that school's log. From then on the browser sends
  `X-School-Id` on every request, and `resolveTenant` makes that school the tenant,
  so every scoped query works on it. The platform permissions are set aside
  there. The header is ignored for anyone but a Super Admin; an unknown school
  answers 404. `/api/auth/refresh` honours it too, so a reload stays in the school.

The browser keeps the entered school per tab (`sessionStorage`) and reloads the
page to enter or leave, so no data from the other place stays in the cache.

### Roles

Only the Super Admin creates, changes or deletes roles (RoleController refuses
everyone else, whatever they hold). Roles without a school (`record_client_id`
NULL) are shared by every school: the built-in ones and those the Super Admin
makes on the platform, so a change reaches every school. Built-in roles keep
their names and cannot be deleted; the Super Admin's own role cannot be changed.
Custom roles a school made earlier stay with that school; the Super Admin changes
them from inside it.

Everyone but the Super Admin, the School Admin included, can give a user only a
role within their own permissions (`assertWithinOwnRights`), and only the Super
Admin gives a user permissions beyond their role (`assertExtraPermissions`).

---

## Academics and students

- One academic year is active and one term current per school. One enrollment per
  student and year is active. Unique keys on generated columns enforce all three.
- A class change closes the old enrollment and opens a new one; nothing is
  overwritten. Students are deleted only when entered by mistake.
- Anything that places students runs in `inEnrollmentLock(schoolId, work)`
  (`utils/studentHelpers.js`): one change at a time per school, so student
  numbers stay unique and classes are never overfilled.
- An import is checked and shown first (`validate`), then checked again and stored
  in one transaction (`commit`): all rows or none. The rows are erased afterwards.
- Promotion moves students from a class of an earlier year into the active year.

---

## Fees

- Code counts in cents (`utils/money.js`); the database and the API use decimals
  as text (`"1500.00"`). Never add amounts as floating-point numbers.
- `InvoiceLines` hold what a student owes: one line per student, item and period
  (unique key), with the price and discount of that day. Later changes to an item
  or discount only affect new lines.
- `Payments` are never changed or deleted. A cancelled one keeps its receipt
  number, and its allocations are taken off the lines.
- `PaymentAllocations` link the two. `spendCredit` (`utils/feeHelpers.js`) is the
  only code that allocates: oldest period first, then the item's priority. What is
  left stays in `Payments.unallocated` and is the student's credit; new invoices
  use it up by themselves.
- `amount = allocated + unallocated` holds for every valid payment; a test checks it.
- Recording a payment requires an `Idempotency-Key` header. The same key answers
  with the same payment, so a repeated request never counts twice.
- Everything that moves money runs in `inEnrollmentLock` (one change at a time per
  school), so receipt numbers have no gaps.
- Percentage discounts are added up first, then fixed ones; never below zero.
- A student admitted after `Clients.billing_cutoff_day` starts with the next period.
- One-time items are billed once per student, in the first period generated.
- Void, undo and cancel need `fees.payments.cancel` and a reason of 10 characters.

---

## Attendance

- `AttendanceRecords` hold one row per student, class and day. Saving sends the
  whole class and replaces what was there.
- No attendance on the weekend (`Clients.weekend_days`, 1 = Monday), on a holiday
  or in the future. Days that became a holiday later are left out of every count.
- A teacher saves today only. Earlier days need `attendance.edit_past` and are
  written to the activity log.
- Rate = (present + late) / all days taken. Excused counts as not there.

---

## Grading

- A template divides 100 marks, in halves, over its components. A subject of a
  class uses the school default unless it has chosen its own.
- A sheet is one subject of one class in one term. `GradeSubmissions` holds its
  state and, from the first score, the template it was entered with. A template
  with scores can only be renamed.
- States: missing → draft → submitted → published. *Return* goes back to draft,
  *unlock* from published to submitted; both need a reason.
- A draft is changed by its teacher, for the current term or an earlier one of the
  active year. A submitted sheet is changed only with `grades.unlock`, and each
  score is written to the activity log. A published one is never changed directly.
- Families and teachers get published grades of a student, the office all of them.
- A missing score is not zero. The average counts only subjects with all scores.
- `Clients.grade_bands` is null until a school names its own results; the app
  then shows the usual names in the user's language.

---

## Report cards

- `utils/reportCards.js` builds a card from **published** grades only, also for
  the office. The card is an A4 page in the browser; "Save as PDF" in the print
  window makes the file.
- Rank: the same average shares a rank and the next one is skipped (1, 2, 2, 4).
  A student without an average has no rank; a card with missing scores is marked.
  `Clients.show_rank` turns ranks off.
- The class teacher writes one comment, the office the other.

---

## Messages

- WhatsApp is opened on the user's own device with a prepared text; nothing is
  sent by the server. `MessageLogs` keeps who opened it, for whom and when, not
  the text, and cannot know whether "send" was pressed.
- Default texts are in `utils/messageTexts.js`, in both languages. A school's own
  text is a row in `MessageTemplates`; only the words listed for that message may
  stand in braces.

---

## Models & associations

Core associations are in `models/associations.js`, those of school features in
`modules/school.js`.

### Key model fields

**User**

- `username`, `phone` (both unique per school), `email`, `password` (bcrypt)
- `role_id`, `record_client_id`, `active`, `must_change_password`, `language`
- Never deleted, only deactivated

**Role**

- `role`, `key` (built-in roles), `plural`, `color`
- `system`, `record_client_id`

**BrandingSettings**

- `record_client_id` (unique per client)
- `settings_json` — full branding object (matches frontend `DEFAULT_BRANDING` shape)

See [Database & migrations](database-and-migrations.md) for the full model table.

---

## Authentication (summary)

Detailed flow: [Authentication & permissions](authentication-and-permissions.md).

An access token (15 minutes) is returned in the answer; a rotating refresh token
(7 days) lives in an httpOnly cookie.

---

## Extending the API

### Add a new resource

1. Add a migration and a model ([how](database-and-migrations.md#adding-a-table))
2. Create `controllers/YourController.js` with `verifyRoles` checks
3. Query school-owned tables only through `scoped(Model, req.tenant.clientId)`
4. Mount it in `modules/school.js`
5. Add frontend RTK Query slice in `features/yourfeature/api/`

### Plugin modules

`modules/index.js` scans `modules/*.js` for `assignRoutes(app)`. Use for large optional features without editing `server.js` repeatedly.

---

## npm scripts

| Script | Action |
|--------|--------|
| `npm run dev` | Nodemon |
| `npm start` | Production |
| `npm run db:migrate` / `db:rollback` / `db:status` | Schema migrations |
| `npm run db:seed` | Roles, permissions, first admin |
| `npm test` | Tests; wipes `somclass_test` (set `MYSQL_BIN` if `mysqldump` is not on the PATH) |
| `npm run backup` / `backup:check` / `backup:restore -- <file> <database>` | See [deployment](deployment.md#backups) |
| `npm run alert:test` | Sends a test alert by each way that is set up (e-mail, webhook) and says which arrived |
| `npm run db:demo` | The demo school `DEMO`; prints its password |
| `npm run smoke -- [url]` | The check after a release: signs in to `DEMO`, records a payment and cancels it; see [testing](testing.md#release-check) |
| `npm run perf` | Fills `<DB_NAME>_perf` with 100 schools of 1,000 students and measures the busiest pages; see [deployment](deployment.md#speed-test) |
| `npm run 2fa:reset -- <username>` | Turns off the second step of a platform account that lost its phone and recovery codes |
| `npm run lint` | ESLint |

---

## Logs & uploads

- Logs: one JSON object per line on stdout/stderr. Search by `requestId`, which
  clients also receive in the `X-Request-Id` header.
- Uploads: `backend/files/` (served under `/uploads/...`). Photos and logos are
  drawn again on upload (`utils/photoHelpers.js`): at most 800 px, WebP, and
  without hidden data such as the place a photo was taken.
- Photo links: `resolveMediaUrl` signs each link (`utils/mediaLinks.js`). It works
  for 30 to 60 minutes and only for that photo. Ask the API again for a new one;
  never store one. With `R2_*` set the photos are in a private bucket and reach
  the browser through the same address.
- Backups: `backend/files/backups/`, encrypted

### A route that takes a file

Put `acceptFile` after `verifyRoles` on that route and read `req.files.file`:

```js
route.post('/', verifyRoles(Roles.student_saveRoles), acceptFile, handler);
```

It keeps one file of at most 2 MB in memory. Nothing is read for a caller without
the permission, and nothing is written to the disk before it is checked. Never
parse files for all routes in `app.js`: then anyone can fill the disk. JSON is
limited to 50 KB on public routes and 1 MB on the others.

---

## CORS

Allowed origins come from `CORS_ORIGIN` (exact addresses, comma separated).

Credentials (cookies) enabled for allowed origins.
