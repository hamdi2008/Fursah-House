# Fursah House

Where founders and opportunities meet. Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, Storage).

The product plan, approved decisions and milestone status live in `../IMPLEMENTATION_PLAN.md`. The design
handoff is in `../design_handoff_fursah_house_mvp/`.

## Prerequisites

- Node.js 24 (`.nvmrc`)
- A Docker runtime for local Supabase. This machine uses [Colima](https://github.com/abiosoft/colima):
  `colima start --cpu 4 --memory 6 --vm-type vz`
- The Supabase CLI is a dev dependency (`npx supabase …`), no global install needed.

## First run

```bash
npm install
npm run db:start            # local Postgres, Auth, Storage, Studio, Mailpit
npx supabase status -o env  # copy API_URL and PUBLISHABLE_KEY into .env.local (see .env.example)
npm run dev                 # http://localhost:3000
```

Local services: Studio http://127.0.0.1:54323 · Mailpit (all outgoing email) http://127.0.0.1:54324.

To try the founder journey: open http://localhost:3000/join, create an account with any address, then open
Mailpit to find the verification email. After changing `supabase/config.toml` or `supabase/templates/`,
restart Supabase (`npm run db:stop && npm run db:start`). `npm run db:reset` rebuilds the local database and
loads `supabase/seed.sql` (sample listings, local only).

Search indexing is off until launch: set `ALLOW_INDEXING=true` only in production, after approval (robots.txt
is generated at build time, so set it before building).

Server-only settings in `.env.local` (see `.env.example`): `SUPABASE_SECRET_KEY` (copies published images to the
public bucket, nothing else) and `MAILPIT_URL` (local email). Production email uses `RESEND_API_KEY` + `EMAIL_FROM`.

## Checks

| Command            | What it runs                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `npm run check`    | typecheck, lint, Prettier, unit tests                                                          |
| `npm test`         | Vitest unit tests (`tests/unit`)                                                               |
| `npm run test:db`  | pgTAP tests against local Supabase (`supabase/tests/database`): privileges, RLS, SQL functions |
| `npm run test:e2e` | Playwright (`tests/e2e`), desktop and 390px mobile, including axe accessibility checks         |
| `npm run db:reset` | Rebuild the local database from `supabase/migrations`                                          |

CI (`.github/workflows/ci.yml`) runs all of the above on every push and pull request once the repo has a GitHub remote.

## Ground rules

- **The database enforces the rules.** Publication, visibility, ownership, moderation and admin checks live in
  Postgres (RLS and `security definer` functions). App code never grants anything the database would refuse.
- **Least privilege by default.** Migrations revoke Supabase's default grants; every table, view and function
  is granted explicitly. `supabase/tests/database/00_helpers.test.sql` keeps that true.
- **Never trust the client** for verification, publication, moderation or admin status.
- **No sample data outside local seeds.** Nothing fabricated ships.
- **Secrets:** only `NEXT_PUBLIC_*` values may reach the browser. The Supabase secret / service-role key is
  server-only and is not needed yet.
- **Next.js 16 differs from older versions** (Proxy instead of Middleware, Cache Components). Read
  `node_modules/next/dist/docs/` before using an unfamiliar API.
