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
│   ├── auth/              # Login, refresh, logout
│   ├── UserController.js
│   ├── RoleController.js
│   ├── CompanyController.js
│   ├── ClientController.js
│   ├── BrandingController.js
│   └── NotificationController.js
├── models/                # Sequelize models; associations.js links them
├── middlewares/
│   ├── verifyJWT.js       # Bearer token validation
│   ├── verifyRoles.js     # Permission string checks
│   ├── tenantScope.js     # req.tenant from JWT
│   ├── requirePasswordChange.js # Blocks temporary passwords
│   ├── requestId.js       # X-Request-Id and request log
│   ├── credentials.js     # CORS
│   ├── mobileCredentials.js
│   └── errorHandler.js
├── migrations/            # Versioned schema changes
├── seeds/                 # Roles, permissions, first admin
├── scripts/               # db:migrate, db:seed
├── roles/                 # Permissions required by each route
├── modules/school.js      # SOMclass features: associations and routes
├── tests/                 # npm test
└── utils/
    ├── tenantScope.js     # scoped(Model, schoolId)
    ├── accessHelpers.js   # Who may touch which user, role, school
    └── sessionHelpers.js  # Login and refresh payload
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
| GET | `/uploads/common/:filename` | Static files |
| GET | `/uploads/users/profile/:filename` | Profile images |
| POST | `/api/auth/*` | Login, password reset |
| POST | `/api/user/token/reqtoken` | Refresh access token |
| GET | `/api/branding/public` | Public branding (login/landing) |

### Protected (JWT + tenant scope)

Applied after `verifyJWT`, `requirePasswordChange` and `tenantScope`:

| Prefix | Controller | Notes |
|--------|------------|-------|
| `DELETE /api/user/logout` | LogoutController | Clears refresh token |
| `/api/users` | UserController | CRUD + profile |
| `/api/roles` | RoleController | CRUD + grouped permissions |
| `/api/companies` | CompanyController | Tenant-scoped companies |
| `/api/clients` | ClientController | Super-admin client management |
| `/api/branding` | BrandingController | GET/PUT per-tenant branding |
| `/api/notifications` | NotificationController | User notifications |
| `/api/dashboard` | DashboardController | Role-aware overview |

---

## Controllers pattern

Controllers export an Express `Router`:

```js
const express = require('express');
const route = express.Router();
const verifyRoles = require('../middlewares/verifyRoles');

route.get('/', verifyRoles(['View Users']), async (req, res) => {
  // filter by req.tenant.clientId when not super admin
});

module.exports = route;
```

Permission middleware reads `req.user.permissions` from the JWT payload.

---

## Multi-tenancy

### Hierarchy

```
Client (record_client_id)
  └── Company (record_company_id)
        └── Users, Roles, Branding, …
```

### `tenantScope` middleware

Sets on each authenticated request:

```js
req.tenant = {
  clientId: req.user.client,
  companyId: req.user.company,
  isSuperAdmin: permissions.includes('Manage Clients'),
};
```

- **Super admin** (`Manage Clients`): can see all clients/companies
- **Regular users**: queries filtered by `record_client_id` / `record_company_id`

JWT payload includes `client` and `company` IDs at login.

---

## Models & associations

All associations are wired in `server.js` (User ↔ Role, Role ↔ Permission, Client ↔ Company, etc.).

### Key model fields

**User**

- `username`, `email`, `password` (bcrypt)
- `role_id`, `record_client_id`, `record_company_id`
- `confirmed`, `active`

**Role**

- `role`, `plural`, `color`, `parent` (hierarchy)
- `system`, `record_client_id`

**BrandingSettings**

- `record_client_id` (unique per client)
- `settings_json` — full branding object (matches frontend `DEFAULT_BRANDING` shape)

See [Database & migrations](database-and-migrations.md) for the full model table.

---

## Authentication (summary)

Detailed flow: [Authentication & permissions](authentication-and-permissions.md).

- **Login:** `POST /api/auth/login` → access token (JSON) + refresh token (httpOnly cookie `rt`)
- **Refresh:** `POST /api/user/token/reqtoken`
- **Logout:** `DELETE /api/user/logout` (requires Bearer token)

Access token payload:

```json
{
  "id": 1,
  "role": "Super Admin",
  "permissions": ["View Users", "..."],
  "client": 1,
  "company": 1
}
```

---

## Optional request encryption

When `ENABLE_ENCRYPTION=true`:

- Request body: `{ "data": "<aes-encrypted-json>" }`
- Response body is encrypted the same way
- Exempt routes: login, logout, token refresh, public branding

Frontend must set `VITE_ENABLE_ENCRYPTION=true` and matching `VITE_SECRET_KEY`.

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
| `npm test` | Tests; wipes `somclass_test` |
| `npm run lint` | ESLint |

---

## Logs & uploads

- Logs: one JSON object per line on stdout/stderr. Search by `requestId`, which
  clients also receive in the `X-Request-Id` header.
- Uploads: `backend/files/` (served under `/uploads/...`)
- Temp uploads: `backend/files/uploads/temp`

---

## CORS

Allowed origins come from `CORS_ORIGIN` (exact addresses, comma separated).

Credentials (cookies) enabled for allowed origins.
