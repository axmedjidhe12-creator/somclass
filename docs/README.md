# Documentation

Technical documentation for SOMclass.

## Guides

1. **[Getting started](getting-started.md)** — Install, configure, and run backend + frontend for the first time.

2. **[Database & migrations](database-and-migrations.md)** — Versioned migrations, seeds, and how to add a table.

3. **[Backend](backend.md)** — Project structure, API routes, controllers, models, middleware, multi-tenancy, and environment variables.

4. **[Frontend](frontend.md)** — App architecture, feature modules, routing, Redux/RTK Query, UI components, branding, and page patterns.

5. **[Authentication & permissions](authentication-and-permissions.md)** — Login, tokens, session refresh, route guards, and the permission system on both sides.

6. **[Architecture](architecture.md)** — High-level diagrams, tenant model, and end-to-end request flows.

7. **[Deployment & operations](deployment.md)** — The server, releases, backups and restores, monitoring, and the launch checklist.

8. **[Testing](testing.md)** — API tests, browser tests before a release, the check after it, and the guide pictures.

9. **[Qorshaha dugsiga ugu horreeya](pilot-plan.md)** — (Somali) Bringing the first school in: decisions, training and 30 days of daily use.

## Who this is for

- Developers onboarding to the codebase
- Teams extending the template with new modules
- Anyone setting up local/staging environments

## Conventions in this repo

| Topic | Convention |
|-------|------------|
| Schema changes | Numbered files in `backend/migrations/`, run with `npm run db:migrate` |
| Seed / reference data | Files in `backend/seeds/`, run with `npm run db:seed` |
| Frontend features | `frontend/src/features/<name>/` with `api/`, `components/`, `pages/` |
| Permissions | String constants (e.g. `"View Users"`) checked on API and in UI |
| Branding | Stored per client in `BrandingSettings`, applied as CSS variables |
