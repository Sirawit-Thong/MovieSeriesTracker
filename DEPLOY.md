# Deployment Guide

## Prerequisites

- **Node.js** >= 18.x
- **Vercel Account** ([vercel.com](https://vercel.com))
- **TMDB API Key** — register at [TMDB Settings](https://www.themoviedb.org/settings/api)
- **PostgreSQL Database** — for production (Vercel Postgres, Supabase, Neon, or any PostgreSQL provider)

---

## Quick Deploy (Vercel)

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/your-username/movie-series-tracker.git
git push -u origin main
```

### 2. Import to Vercel

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your GitHub repository
3. Vercel auto-detects **Next.js** — framework preset will be set automatically
4. Click **Deploy** (it will use default settings first)

### 3. Configure Environment Variables

In the Vercel Dashboard → **Settings → Environment Variables**, add:

| Variable | Value | Environments |
|---|---|---|
| `TMDB_API_KEY` | Your TMDB API key | Production, Preview, Development |
| `DATABASE_URL` | PostgreSQL connection string | Production, Preview |

> **Never commit `.env.local` or real credentials to Git.**

---

## Environment Variable Setup

### Local Development

Copy the example file and fill in your values:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```
TMDB_API_KEY=your_actual_tmdb_api_key
DATABASE_URL="file:./dev.db"
```

For local development, SQLite is used by default (`file:./dev.db`).

### Production (Vercel)

The production `DATABASE_URL` must use a **PostgreSQL** connection string. Examples:

- **Vercel Postgres**: `postgresql://user:password@host:5432/dbname?sslmode=require`
- **Supabase**: `postgresql://postgres:password@db.xxx.supabase.co:5432/postgres`
- **Neon**: `postgresql://user:password@ep-xxx.us-east-2.aws.neon.tech/dbname?sslmode=require`

---

## Database Migration (SQLite → PostgreSQL)

### Why PostgreSQL for Production?

- SQLite uses file-based storage, which is **ephemeral** on Vercel (serverless functions lose file changes between invocations)
- PostgreSQL provides persistent, scalable storage with connection pooling

### Migration Steps

#### 1. Set Up a PostgreSQL Database

Choose a provider and create a database. Obtain the connection string.

#### 2. Update Environment Variables

Set `DATABASE_URL` in your Vercel project to the PostgreSQL connection string.

#### 3. Update Prisma Schema (if needed)

The current schema uses SQLite provider. For PostgreSQL, you need to either:

**Option A: Use the schema provider from environment** (recommended — handled in `prisma.config.ts`):

```typescript
// prisma.config.ts automatically selects provider based on DATABASE_URL
```

**Option B: Use a separate schema for production:**

Create `prisma/schema.postgresql.prisma` with `provider = "postgresql"`.

#### 4. Run Migrations

```bash
# Generate the Prisma client
npx prisma generate

# Create and apply migration to PostgreSQL
npx prisma migrate deploy
```

#### 5. Seed the Database (optional)

```bash
npx tsx prisma/seed.ts
```

---

## Schema Additions: EpisodeWatch / AdminAuditLog (Wave 4)

Wave 4 adds two additive tables (`episode_watches`, `admin_audit_logs`) with
a committed migration at
`prisma/migrations/20261215130511_episode_watch_admin_audit/`. The Vercel
build command runs `prisma generate`, the Next build, and `serwist build`
(see `vercel.json`) — no migrate-deploy-in-build — so after deploying, the
owner applies the schema once against the production database:

```bash
DATABASE_URL="<prod connection string>" npx prisma migrate deploy
```

`migrate deploy` is the way: this repo carries full migration history under
`prisma/migrations/`. Do **not** mix `npm run db:push` into a database that
migrations manage — schema-syncing outside migration history drifts the
database from the recorded migrations and breaks future `migrate deploy`
runs.

Until the tables are applied the features are dormant but safe: episode
reads return empty (TV pages fall back to read-only episode lists), episode
toggles fail with the generic 500 and the detail UI shows its honest error
state, audit writes are swallowed after logging, and the admin audit page
renders its empty state.

---

## Build Verification

Before deploying, verify the build works locally:

```bash
# Install dependencies (exact lockfile install, as Vercel does)
npm ci --legacy-peer-deps

# Generate Prisma client
npx prisma generate

# Build the project (Turbopack is the default);
# `npm run build` = `next build && serwist build`
npm run build
```

`serwist build` runs `serwist.config.js` (the Serwist configurator in the
repo root) and generates the service worker at `public/sw.js` from
`src/app/sw.ts` at build time — `public/sw.js` is gitignored and never
committed.

The `vercel.json` configuration is the source of truth for deployment
commands: its `buildCommand` runs
`npx prisma generate && next build && serwist build` automatically during
Vercel deployment.

---

## Post-Deployment Verification

After deploying, verify the following:

### 1. Locale Routing

- Visit `https://your-app.vercel.app/` — should redirect to `/en` or `/th` based on browser language
- Visit `https://your-app.vercel.app/en` — should display English content
- Visit `https://your-app.vercel.app/th` — should display Thai content

### 2. TMDB Integration

- Search functionality should return results from TMDB API
- Movie and TV series pages should display TMDB data

### 3. Database Connectivity

- Check Vercel function logs for any database connection errors
- Verify data persists across page reloads

### 4. PWA (Service Worker)

- The PWA is disabled in development and enabled in production
- Verify service worker registration in browser DevTools → Application → Service Workers

---

## Project Configuration

### Vercel Settings (`vercel.json`)

| Setting | Value | Purpose |
|---|---|---|
| `framework` | `nextjs` | Auto-detect Next.js build settings |
| `buildCommand` | `npx prisma generate && next build && serwist build` | Generate Prisma client, build (Turbopack), then generate the Serwist service worker |
| `installCommand` | `npm ci --legacy-peer-deps` | Install dependencies from the lockfile exactly |
| `regions` | `sin1` | Deploy to Singapore region |

### How i18n Routing Works

1. **Proxy** (`src/proxy.ts`, the Next.js proxy — formerly middleware) intercepts requests and detects the preferred locale from browser/cookies
2. Requests without a locale prefix (e.g., `/`) are **redirected** to the locale-prefixed path (e.g., `/en`)
3. The `next-intl` middleware inside the proxy handles all locale detection and routing
4. Supported locales: `en` (English), `th` (Thai)

---

## Registration and Google Sign-In

Registration is **open by default**. It is closed only when the exact
string `false` is set:

| Variable | Where it is read |
|---|---|
| `ALLOW_REGISTRATION` | Server-side gate (`'false'` closes registration) |
| `NEXT_PUBLIC_ALLOW_REGISTRATION` | Build-time mirror used to hide Sign up links in the Header and on the login page |

Unset, empty, or any other value (e.g. `true`) keeps registration open.
`NEXT_PUBLIC_*` values are inlined at build time, so changing
`NEXT_PUBLIC_ALLOW_REGISTRATION` requires a rebuild/redeploy. The UI
hiding is cosmetic only — the server-side gate is authoritative.

When closed:

- **Credentials:** `POST /api/auth/register` returns
  `403 {error: 'Registration is closed'}` immediately after the JSON body
  is parsed, before validation, duplicate-email checks, or user creation.
- **Google:** new Google users are rejected in the NextAuth `signIn`
  callback in `src/lib/auth/config.ts`. That callback is a clean gate
  point: in the shipped `@auth/core` callback handler
  (`node_modules/@auth/core/lib/actions/callback/index.js`), the `signIn`
  callback runs via `handleAuthorized(...)` **before**
  `handleLoginOrRegister(...)` calls the adapter's `createUser`. Rejecting
  there creates no orphan user/account row, so a retry cannot bypass the
  gate. Existing Google users with a linked account can still sign in
  while registration is closed; only brand-new Google identities are
  blocked. (An unlinked Google sign-in matching an existing email was
  already rejected by Auth.js's default account-linking policy before
  this gate existed; linking a Google identity to an existing account
  while signed in was previously allowed and is now also blocked while
  closed, because the callback cannot distinguish that case.)
- **Full Google lockdown alternative:** unsetting `GOOGLE_CLIENT_ID` /
  `GOOGLE_CLIENT_SECRET` removes the Google provider entirely (the
  provider is only registered when both are set). Tradeoff: **existing
  Google users also lose Google sign-in completely**, not just new ones.

---

## Break-Glass: Manual Password Recovery

There is no password-reset email flow. An operator with shell/database
access can set a new password directly. Run from the repo root, with the
same environment the app uses (`DATABASE_URL`, and in production also
`AUTH_SECRET` / `TMDB_API_KEY` — `src/lib/db` asserts these):

```bash
cat > reset-password.mts <<'EOF'
import {hashPassword} from './src/lib/auth/password';
import prisma from './src/lib/db';

const email = process.env.RESET_EMAIL;
const password = process.env.NEW_PASSWORD;
if (!email || !password) {
  throw new Error('RESET_EMAIL and NEW_PASSWORD are required');
}

const passwordHash = await hashPassword(password);
await prisma.user.update({where: {email}, data: {passwordHash}});
await prisma.$disconnect();
console.log(`Password updated for ${email}`);
EOF

RESET_EMAIL='user@example.com' NEW_PASSWORD='<temporary password>' npx tsx reset-password.mts
rm reset-password.mts
```

Then have the user sign in with the temporary password and change it
from their profile. Setting a password on a Google-only account
(`passwordHash` is null) also enables email/password sign-in for it.

Warnings:

- **Existing sessions stay valid.** Sessions use the JWT strategy
  (`session: {strategy: 'jwt'}` in `src/lib/auth/config.ts`), and there
  is no `sessionVersion` column on `User`. Changing the password does
  **not** revoke tokens already issued; they remain valid until they
  expire. Deleting rows from the `sessions` table does **not** sign
  anyone out under the JWT strategy (there are no server-side session
  rows backing these logins).
- **To force one user out now:** ban the account in Admin → Users. The
  proxy redirects banned sessions to the login page and blocks their
  API calls, and the `jwt` callback re-reads the `banned` flag from the
  database. Unban after handover if appropriate.
- **To force everyone out:** rotate `AUTH_SECRET` and redeploy. This
  invalidates every JWT (all users must sign in again).

---

## Troubleshooting

### Build Fails with Prisma Error

```
Error: Prisma has detected that this project uses `@prisma/client` but there is a `prisma/schema.prisma` that could not be found.
```

**Fix**: Ensure `npx prisma generate` runs before `next build`. The `vercel.json` build command handles this.

### Database Connection Timeout

```
Error: Can't reach database server
```

**Fix**: Check that:
- `DATABASE_URL` is correctly set in Vercel environment variables
- Your PostgreSQL provider allows connections from Vercel's IP ranges
- SSL mode is enabled (`?sslmode=require`)

### Locale Routing Not Working

**Fix**: Ensure:
- The `next-intl` middleware is configured in the proxy at `src/proxy.ts`
- The `[locale]` dynamic segment exists in `src/app/[locale]/`
- No Vercel rewrite in `vercel.json` conflicts with the proxy (the proxy runs first)
