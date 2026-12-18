# Authentication & permissions

How login, tokens, session refresh, and permission checks work across backend and frontend.

---

## Authentication flow

```
┌──────────┐     POST /api/auth/login      ┌──────────┐
│ Frontend │ ────────────────────────────► │ Backend  │
│          │ ◄── accessToken + user JSON   │          │
│          │ ◄── Set-Cookie: rt (refresh)  │          │
└──────────┘                               └──────────┘
      │
      │  Store user + accessToken in Redux + localStorage
      ▼
┌──────────┐     Authorization: Bearer     ┌──────────┐
│ Frontend │ ────────────────────────────► │ Backend  │
│          │     (protected routes)        │ verifyJWT│
└──────────┘                               └──────────┘
```

### Login

**Endpoint:** `POST /api/auth/login`

**Body:**

```json
{
  "userOrEmail": "admin",
  "password": "your password",
  "device": "Mozilla/5.0 ..."
}
```

**Response (success):**

```json
{
  "accessToken": "<jwt>",
  "user": {
    "id": 1,
    "username": "admin",
    "first_name": "Admin",
    "permissions": ["View Users", "Add Users", "..."],
    ...
  }
}
```

**Refresh token:** httpOnly, SameSite=Strict cookie `rt` (Secure in production).

**Temporary passwords:** an account created by an admin, and the first Super
Admin, has `must_change_password`. Until it is changed the API answers 403
`PASSWORD_CHANGE_REQUIRED` and the app shows `/auth/change-password`.

**Frontend:** `login-form.jsx` → `setCredentials` → navigate to `initialPath`.

Optional: login body encrypted when `ENABLE_ENCRYPTION=true` / `VITE_ENABLE_ENCRYPTION=true`.

### Session refresh

On every app load, if a token exists in storage:

**Endpoint:** `POST /api/user/token/reqtoken`  
**Cookie:** `rt` sent automatically (`credentials: "include"`)

Returns fresh `accessToken` and updated `user` (including permissions). Implemented in `SessionRefresh.jsx`.

This ensures role/permission changes apply after a page refresh without re-login.

### Token refresh on 403

`apiSlice.js` base query: on 403, attempts refresh; on failure dispatches `logOut()`.

### Logout

**Endpoint:** `DELETE /api/user/logout`  
**Header:** `Authorization: Bearer <token>`

Clears refresh token server-side; frontend calls `logOut()` and clears `localStorage`.

---

## Route guards (frontend)

| Guard | File | When |
|-------|------|------|
| `RequireAuth` | `RequireAuth.jsx` | Protected app routes — no session → `/auth/login` |
| `RequireGuest` | `RequireGuest.jsx` | Login page — has session → `initialPath` |
| `PermissionGuard` | `PermissionGuard.jsx` | Per-route permission check |

### Landing vs login behavior

| URL | Logged out | Logged in |
|-----|------------|-----------|
| `/` | Show landing | Show landing (no redirect) |
| `/auth/login` | Show login form | Redirect to `initialPath` |

---

## JWT payload

Access token (decoded by `verifyJWT`):

```js
{
  id: userId,
  role: "Super Admin",
  role_key: "super_admin", // stable: use this in code, not `role`
  must_change_password: false,
  permissions: ["View Users", "Preferences", ...],
  client: 1,    // record_client_id
  company: 1,   // record_company_id
}
```

Available as `req.user` on the backend after `verifyJWT`.

---

## Permission model

### Storage

| Layer | Where |
|-------|--------|
| Database | `permissions`, `role_permissions`, `user_permissions` |
| JWT | `permissions` array on access token |
| Frontend Redux | `auth.user.permissions` |

### How permissions are resolved at login

1. Permissions from user's **role** (`RolePermission`)
2. Plus **direct** user grants (`UserPermission`)
3. Merged into a deduplicated string array on the JWT

### Special permission: `Public Access`

A normal permission held by every role. It opens the dashboard and nothing else.

### Super admin

`req.tenant.isSuperAdmin` is true only for the `super_admin` role. A school admin
cannot assign that role or grant `Manage Clients` / `Manage Companies`.

---

## Permission strings (default seed)

Defined in `seeds/permissions.js`. New SOMclass features use the specification's
keys (`students.view`, `fees.payments.create`, ...). The template screens keep
their original names:

### Users

| Permission | Typical use |
|------------|-------------|
| `View Users` | List and detail |
| `View Detail` | Extended user detail |
| `Add Users` | Create user |
| `Edit Users` | Update user |
| `Delete Users` | Delete user |

### Roles

| Permission | Typical use |
|------------|-------------|
| `View Role` | List roles, permissions page |
| `Add Role` | Create role |
| `Edit Role` | Update role + assign permissions |
| `Delete Role` | Delete role |

### Settings & tenancy

| Permission | Typical use |
|------------|-------------|
| `Preferences` | Companies, branding save |
| `Manage Companies` | Company CRUD |
| `Manage Clients` | Client CRUD, super admin |
| `Public Access` | Broad read access |

---

## Backend enforcement

```js
const verifyRoles = require('../middlewares/verifyRoles');

route.get('/', verifyRoles(['View Users']), handler);
route.post('/', verifyRoles(['Add Users']), handler);
```

`verifyRoles` checks `req.user.permissions`. It does not check ownership:
a teacher, parent or student with `students.view` may only see their own records,
so the feature must check that too (specification 5.3, "own").

---

## Frontend enforcement

### Route level

```jsx
<Route
  path="/users"
  element={
    <PermissionGuard permissions={["View Users"]}>
      <UsersPage />
    </PermissionGuard>
  }
/>
```

Options:

- `requireAll` — user must have **all** listed permissions
- `silent` — no error toast on deny
- `redirectTo` — custom redirect target

### Component level

```js
const { canAccess } = usePermissions();

if (canAccess(["Edit Users"])) {
  // show edit button
}
```

### Navigation

`config/navigation.js` attaches `permissions` to each nav item. `filterNavByPermissions` hides items the user cannot access.

`initialPath` = first visible nav item path (used after login and guest redirect).

---

## Role configuration files

### Backend reference

`backend/roles/*.js` lists the permissions each route accepts.

### Frontend maps

`frontend/src/app/slices/role/` — same structure, used by `commonSlice.permissions` for feature-level checks in pages.

---

## Adding a new permission

1. **Seed** — add it with a new id in `seeds/permissions.js`
2. **Link to roles** — `ROLE_PERMISSIONS` in the same file, then `npm run db:seed`
3. **Backend route** — `verifyRoles(['Your Permission'])`
4. **Frontend route** — `PermissionGuard permissions={["Your Permission"]}`
5. **Navigation** — add to `navigation.js` item
6. **Re-login or refresh** — permissions are embedded in JWT until refresh

---

## Security checklist

- [ ] Use strong `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`
- [ ] Enable HTTPS in production (required for secure cookies)
- [ ] Align `ENABLE_ENCRYPTION` on frontend and backend if used
- [ ] Set `CORS_ORIGIN` to the exact production address
