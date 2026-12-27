# Authentication & permissions

## Signing in

| Who | Page | Endpoint | Body |
|-----|------|----------|------|
| School users | `/auth/login` | `POST /api/auth/login` | `schoolCode`, `identifier`, `password` |
| SOMclass team | `/platform/login` | `POST /api/auth/platform/login` | `identifier`, `password`, and `code` when it is asked for |

`identifier` is the username or the phone number, written in any usual way. Both
are unique within one school, so two schools can each have a user `ahmed`.

The answer is `{ user, branding, accessToken }`, plus the refresh token in an
httpOnly, SameSite=Strict cookie `somclass_rt` (Secure in production).

- A wrong code, username or password all give the same message.
- 5 wrong passwords within 15 minutes stop signing in for 15 minutes, counted in
  two places (`utils/loginDevices.js`):
  - A browser the user has signed in with before has its own count. It is
    recognised by the httpOnly cookie `somclass_device` (180 days).
  - All other browsers share the count of the account.

  So a stranger who knows a school code and a username cannot lock the owner out
  of their own phone or computer. They still get no more than 5 guesses. While
  someone is guessing, the owner cannot sign in on a *new* device.
- 10 failed logins a minute are allowed per address. Successful logins are not
  counted, because a whole school often shares one address.
- There is no reset by email. An administrator gives a temporary password, shown
  once. Until it is replaced the API answers 403 `PASSWORD_CHANGE_REQUIRED` and
  the app shows `/auth/change-password`.

## The second step (platform accounts)

A Super Admin can open every school, so a password alone is not enough: signing
in also needs a code from an authenticator app (TOTP, RFC 6238). It is required
when `TWO_FACTOR_REQUIRED=true`, which production demands; elsewhere it is each
person's choice, under **My profile**. Users of schools do not have it.

| Endpoint (`/api/auth/two-factor`) | Needs | Does |
|------|-------|------|
| `POST /setup` | password | A new secret, as text and as a link for the QR code |
| `POST /confirm` | a first code | Turns it on, signs out other devices, answers 8 recovery codes |
| `POST /recovery-codes` | password and code | 8 new ones; the old ones stop working |
| `POST /off` | password and code | Turns it off, for example to change phones |

- With the right password but no `code`, the login answers
  `{ "two_factor_required": true }` and no session. The browser sends everything
  again with the code. Wrong codes count like wrong passwords.
- Each code works once. A recovery code goes in the same field.
- The secret is encrypted with a key made from `ACCESS_TOKEN_SECRET`; recovery
  codes are stored as SHA-256 only (table `UserTwoFactors`). After changing
  `ACCESS_TOKEN_SECRET`, sign in with a recovery code, turn it off and on again.
- Until a required second step is set up the API answers 403
  `TWO_FACTOR_SETUP_REQUIRED` and the app shows `/auth/two-factor`.
- Phone and recovery codes both lost: `npm run 2fa:reset -- <username>` on the
  server. It is written to the activity log.

## The session

| Token | Lives | Kept in |
|-------|-------|---------|
| Access token (JWT) | 15 minutes | Memory only, never `localStorage` |
| Refresh token (random, stored as a hash) | 7 days | httpOnly cookie |

- `POST /api/auth/refresh` replaces the refresh token on every use. The app calls
  it after a page reload and on a 401.
- Using a token that was already replaced ends the whole session and is written
  to the activity log: it may have been stolen. Within 10 seconds it counts as a
  retry instead, because a weak network can lose the answer.
- `refresh` and `logout` need the header `X-Requested-With: XMLHttpRequest`,
  which other sites cannot send.
- The access token only says who the caller is. `verifyJWT` reads role,
  permissions and status from the database on every request, so deactivating a
  user, suspending a school or changing a role applies at once.
- Changing the password signs out the user's other devices. A reset signs out
  all of them.

## Permissions

A user has the permissions of the role, plus extra ones granted to that person.
They are strings such as `View Users` or `fees.payments.create`, listed in
`backend/seeds/permissions.js` with the default role mapping.

Rules the API enforces (`utils/accessHelpers.js`):

- Nobody changes their own role, permissions or active state.
- Everyone but the Super Admin, the School Admin included, gives a user only a
  role within their own permissions. Only the Super Admin gives a user
  permissions beyond their role.
- `platform.*` permissions are never on a school's role or user.
- Only the Super Admin creates, changes or deletes roles ([backend](backend.md#roles)).
  Built-in roles keep their names and cannot be deleted.
- Users are never deleted, only deactivated.

A permission does not check ownership: a teacher, parent or student with
`students.view` may only see their own records, so the feature must check that
too (specification 5.3, "own"). Use `visibleStudentWhere(req)`,
`findVisibleStudent(req, id)` and `visibleClassWhere(req)` from
`utils/academicHelpers.js`; what the caller may not see answers 404.

Parents and students hold `fees.invoices.view` and `fees.payments.view` for their
own statement and receipts only. The school-wide lists (outstanding, reports) are
for the office. The accountant records payments; only the school admin cancels them.

The same holds for `attendance.view` and `grades.view`: a family reads its own
student under `/api/students/:id`. Teachers open the classes they teach or lead,
and enter grades only for subjects assigned to them. A user with the role
`class_teacher` may also read the other subjects of the own class.

Logins of parents and students are created on their own pages. Parents sign in
with their phone, students with their student number.

### Backend

```js
route.get('/', verifyRoles(Roles.user_viewRoles), handler); // roles/*.js
route.get('/mine', verifyRoles.anyUser, handler);            // only the caller's own data
```

### Frontend

- Pages: the permission is the third value of the route in `AppRouter.jsx`.
- Menu: `permissions` in `config/navigation.js`.
- Buttons: `const { canAccess } = usePermissions()`.

These only hide things. The API decides.

### Adding one

1. Add it with a new id in `seeds/permissions.js`, and to the roles that get it.
2. Run `npm run db:seed`.
3. Use it in the route, the page and the menu.
4. Add its name to `permissions` in `frontend/src/i18n/so.js` and `en.js`.

## Activity log

`audit(req, { action, entity, entityId, oldValue, newValue })` writes one row to
`AuditLogs`. Rows cannot be changed or deleted through the app. Never pass
passwords or tokens. New actions need a name under `audit` in both languages.
