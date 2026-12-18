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
│  clients · companies · users · roles · permissions · branding   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Multi-tenant data model

```
Client (one school)
  │
  ├── Company (school profile, one per school)
  ├── Users
  ├── Roles (custom roles of this school)
  └── BrandingSettings
```

**Scoping columns** on tenant-owned records:

- `record_client_id`
- `record_company_id`

**System records** (e.g. Super Admin role) may have `record_client_id: null` and `system: 1`.

---

## Request lifecycle (authenticated API)

```
1. Client sends Authorization: Bearer <accessToken>
2. verifyJWT        → decode JWT → req.user
3. requirePasswordChange → blocks temporary passwords
4. tenantScope      → req.tenant { clientId, companyId, isSuperAdmin }
5. verifyRoles      → check permission strings (if on route)
6. Controller       → query with tenant filters
7. JSON response    → (optionally encrypted)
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
MySQL branding_settings.settings_json
      │
      ▼ GET /api/branding (auth) or /api/branding/public (guest)
BrandingBootstrap → dispatch(setBranding)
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

User edits in General Settings → `PUT /api/branding` → same flow.

---

## Schema vs data changes

| Change type | Where to change | How to apply |
|-------------|-----------------|--------------|
| New column/table | `migrations/NNNN-*.js` and `models/*.js` | `npm run db:migrate` |
| Roles/permissions | `seeds/*.js` | `npm run db:seed` |
| First-time setup | — | Both, in that order |

---

## Feature module boundaries

Each domain (users, roles, companies, clients, settings) is isolated under `frontend/src/features/<name>/`:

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
| `app/slices/role/` | Permission map for new features |

---

## Tech choices (rationale)

| Choice | Why |
|--------|-----|
| Versioned migrations | Known, reversible schema on every environment |
| JWT + refresh cookie | Stateless API access + secure token rotation |
| RTK Query | Cached server state, mutations, tag invalidation |
| Permission strings | Flexible RBAC without hard-coded role IDs in UI |
| Per-client branding JSON | White-label SaaS without redeploying frontend |
| Static detail/edit paths + Redux editId | Simpler routes; IDs in sessionStorage for refresh |

---

## Related documentation

- [Getting started](getting-started.md)
- [Database & migrations](database-and-migrations.md)
- [Backend](backend.md)
- [Frontend](frontend.md)
- [Authentication & permissions](authentication-and-permissions.md)
