# Architecture

High-level overview of SOMclass.

---

## System diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser (SPA)                           │
│  React · Redux · RTK Query · React Router · Tailwind/shadcn    │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP(S) + cookies
                             │ Bearer JWT on API calls
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Express API (server.js)                      │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────────┐ │
│  │ Public      │  │ JWT + Tenant │  │ Controllers             │ │
│  │ auth,       │  │ middleware   │  │ users, roles, branding… │ │
│  │ branding    │  │              │  │                         │ │
│  └─────────────┘  └──────────────┘  └─────────────────────────┘ │
└────────────────────────────┬────────────────────────────────────┘
                             │ Sequelize
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                         MySQL                                   │
│  clients · users · roles · permissions · tokens · audit log     │
└─────────────────────────────────────────────────────────────────┘
```

---

## Multi-tenant data model

```
Client (one school)
  │
  ├── Users (and their refresh tokens)
  ├── Roles (only this school's own; shared roles have no school)
  ├── BrandingSettings
  └── AuditLogs
```

**Scoping column** on school-owned records: `record_client_id`. Client 1 is the
platform itself.

**System records** (e.g. Super Admin role) may have `record_client_id: null` and `system: 1`.

---

## Request lifecycle (authenticated API)

```
1. Client sends Authorization: Bearer <accessToken>
2. verifyJWT        → token, then user, role and school from the database
                      → req.user, req.tenant { clientId, school, isSuperAdmin }
3. requirePasswordChange → blocks temporary passwords
4. verifyRoles      → check permission strings
5. Controller       → zod validation, queries through scoped(Model, clientId)
6. JSON response, or errorHandler → { error, code, message, details }
```

---

## Frontend data flow

```
User action (page / form)
      │
      ▼
RTK Query hook (useGetUsersQuery, useLoginMutation, …)
      │
      ▼
apiSlice fetchBaseQuery
  · baseUrl: VITE_API_URL
  · headers: Authorization from Redux
  · credentials: include (cookies)
      │
      ▼
Backend API
      │
      ▼
RTK Query cache update (tags invalidate → refetch)
      │
      ▼
React re-render
```

---

## Branding data flow

```
MySQL BrandingSettings.settings_json
      │
      ▼ with the session (signed in) or GET /api/branding/public (visitor)
dispatch(setBranding)
      │
      ▼
brandingSlice (Redux)
      │
      ▼
BrandingProvider → applyBranding() → CSS variables on <html>
      │
      ▼
All UI components use Tailwind tokens (bg-background, text-primary, …)
```

User edits in Appearance → `PUT /api/branding` → same flow.

---

## Schema vs data changes

| Change type | Where to change | How to apply |
|-------------|-----------------|--------------|
| New column/table | `migrations/NNNN-*.js` and `models/*.js` | `npm run db:migrate` |
| Roles/permissions | `seeds/*.js` | `npm run db:seed` |
| First-time setup | — | Both, in that order |

---

## Feature module boundaries

Each domain (users, roles, schools, audit, settings) is isolated under `frontend/src/features/<name>/`:

- Own API slice (RTK Query)
- Own pages and forms
- Shared UI from `components/common/` and `components/ui/`

Backend mirrors with one controller per resource.

---

## Extension points

| Location | Use for |
|----------|---------|
| `backend/modules/school.js` | Feature associations and routes |
| `backend/migrations/` + `backend/models/` | New tables |
| `backend/seeds/` | New permissions and roles |
| `frontend/src/features/` | New admin modules |
| `frontend/src/config/navigation.js` | Sidebar entries |
| `frontend/src/app/AppRouter.jsx` | New routes |
| `frontend/src/i18n/{so,en}.js` | Texts and permission names |

---

## Tech choices (rationale)

| Choice | Why |
|--------|-----|
| Versioned migrations | Known, reversible schema on every environment |
| JWT + refresh cookie | Stateless API access + secure token rotation |
| RTK Query | Cached server state, mutations, tag invalidation |
| Permission strings | Flexible RBAC without hard-coded role IDs in UI |
| Per-client branding JSON | White-label SaaS without redeploying frontend |
| Role and school read on every request | A deactivated user or suspended school is out at once |

---

## Related documentation

- [Getting started](getting-started.md)
- [Database & migrations](database-and-migrations.md)
- [Backend](backend.md)
- [Frontend](frontend.md)
- [Authentication & permissions](authentication-and-permissions.md)
