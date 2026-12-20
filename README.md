# SOMclass

School management system for private primary and secondary schools in Jigjiga and
the Somali Region of Ethiopia. Many schools share one deployment; each sees only
its own data.

Requirements: [SOMclass Project Specification v1.1.pdf](<SOMclass Project Specification v1.1.pdf>)

| Layer | Stack |
|-------|-------|
| Frontend | React 19, Vite, Redux Toolkit, RTK Query, Tailwind CSS v4, shadcn/ui |
| Backend | Node.js, Express 5, Sequelize, MySQL 8 |
| Auth | JWT access tokens, httpOnly refresh cookie |

```
backend/    API, models, migrations, seeds, tests
frontend/   React app
docs/       Technical documentation
```

Start with [Getting started](docs/getting-started.md), then see the
[documentation index](docs/README.md).

## Status

Complete: Phase 0 (template hardening), Phase 1 (schools, sign-in, users, roles,
activity log, Somali and English), Phase 2 (academic years, classes, subjects,
students, parents, Excel import, promotion), Phase 3 (fees, invoices, payments,
receipts, outstanding list, reports), Phase 4 (attendance, holidays, grading
templates, grade entry, submission and publishing) and Phase 5 (report cards,
dashboards, WhatsApp messages, announcements, logo and display settings, data
export). The original rental code is kept under the git tag `hoyrent-original`.
