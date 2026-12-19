# Getting started

Local setup for development.

## Requirements

- Node.js 22 or newer
- MySQL 8 (production target). MariaDB 10.4 from XAMPP works for development.

## 1. Databases

```sql
CREATE DATABASE somclass_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE somclass_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

`somclass_test` is wiped by every test run. Never put real data in it.

## 2. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Fill in `.env`: the two token secrets (the file shows the command that makes
them) and `DEFAULT_ADMIN_PASSWORD` (at least 12 characters). The server does not
start with missing or weak values, and says which one is wrong.

```bash
npm run db:migrate   # create or update the tables
npm run db:seed      # roles, permissions, first Super Admin
npm run dev          # http://localhost:4100
```

## 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev          # http://localhost:5180
```

## 4. Sign in

Open http://localhost:5180/auth/login. The username is `admin` and the password is
your `DEFAULT_ADMIN_PASSWORD`. You must choose a new password at first login.

## After pulling new code

```bash
cd backend && npm install && npm run db:migrate && npm run db:seed
```

## Common problems

| Problem | Fix |
|---------|-----|
| `Invalid environment configuration` | Correct the variables it lists in `backend/.env` |
| `Database is not up to date` | `npm run db:migrate` |
| Browser shows a CORS error | Add the exact frontend address to `CORS_ORIGIN` |
| Login works but the menu is empty | `npm run db:seed`, then reload the page |
