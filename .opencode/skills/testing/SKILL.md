---
name: testing
description: Prove every acceptance criterion in MovieSeriesTracker with the narrowest executable check, red before green. Load before implementing or reviewing any change, when writing or running tests, and before claiming work is done.
---

# Testing

A criterion without a check is a wish. Every criterion gets one row, one
narrowest check, and a red proof before its green is trusted.

Repo facts this skill rests on: Next.js 16 App Router (`package.json`,
`eslint-config-next` 16.3.1), Vitest 4 (`vitest.config.mts`), Prisma 7 /
PostgreSQL, CI gate in `.github/workflows/ci.yml`. `AGENTS.md` warns this
Next version has breaking changes: read `node_modules/next/dist/docs/`
before judging or writing Next APIs. `node_modules` is installed.

## 1. One row per criterion

Fill this before writing code, not after:

| Criterion | Failure it prevents | Check | Red proof | Command | Pass condition |
|---|---|---|---|---|---|

- **Criterion** - the observable behaviour, in user/API terms.
- **Failure it prevents** - the specific bug or regression.
- **Check** - the narrowest thing that can catch it (ladder below).
- **Red proof** - the check failed once, for the intended reason, on the
  code without the fix. A check that never went red proves nothing.
- **Command** - exact, copy-pasteable. No invented scripts.
- **Pass condition** - observable output (status code, JSON body, test
  count), not "looks right".

## 2. Narrowest check in this repo

`unit > component > integration > e2e > manual script > benchmark`

Pick the narrowest rung that can actually reach the failure. A narrow
check that cannot reach it is decoration; a wide check for a narrow bug
is slow and flaky.

### Unit (default)

- Tests are co-located: `src/**/*.test.ts(x)` per `vitest.config.mts`
  (`environment: 'node'`, `globals: true`, `@` alias to `src`).
- Follow the existing style: explicit `import {describe, it, expect, vi}`
  from `vitest`, subject imported from its real module. Examples:
  `src/lib/logger.test.ts`, `src/lib/tmdb/rate-limiter.test.ts`,
  `src/lib/ingestion/credit-sync.test.ts`,
  `src/lib/ingestion/sync-lock.test.ts`.
- Run one file with: `npm test -- src/lib/<name>.test.ts`
  (`test` script is `vitest run` in `package.json`).
- In `src/lib/ingestion/sync-lock.test.ts`, the DB boundary is mocked with
  `vi.hoisted` + `vi.mock('../db', ...)`. That is the pattern: mock the
  boundary, never the subject.

### API routes

Test the handler directly as a unit. Mock only its boundaries:

- auth session: `auth()` from `@/lib/auth/config`
- Prisma/queries: the query module the route imports
  (e.g. `upsertAnnotation` from `@/lib/db/user-queries`)
- TMDB: `fetchOnMiss` from `@/lib/ingestion/on-demand`, or `fetch`

No database, no `.env`, no TMDB key, no network. Build a plain `Request`
with a JSON body, call the handler, assert status and JSON body. Never
`npm run db:push`, `npm run db:migrate`, or `npm run db:seed` in a test.
`NextResponse.json` works unmocked under the vitest `node` environment
with a plain `Request` (proven 2026-12-15) — do not mock `next/server`.

Read each boundary's real signature before mocking it, then give mocks
those exact shapes. Typical shapes in this repo (verify in source):

- `auth()` resolves to `{user: {id}}` (session) — see `@/lib/auth/config`.
- `fetchOnMiss(type, tmdbId)` resolves to `{dbId, tmdbId, ...}` or
  `null` — see `src/lib/ingestion/on-demand.ts`.
- `upsertAnnotation(userId, entityType, entityId, {watchStatus})` —
  argument order matters; see `src/lib/db/user-queries.ts`.

Reset mocks and re-apply default resolved values in `beforeEach`, so
one test's stubbing cannot leak into the next.

### Components

There is no DOM test setup: `vitest.config.mts` sets
`environment: 'node'`, and `package.json` has no Testing Library/jsdom.
Do not invent one mid-change. Extract pure logic to `src/lib/` and
unit-test it there; for render behaviour use `typecheck` + `build` in
the gate, plus a manual browser check recorded with its steps and
output (see rung below). Adding test infrastructure is its own change
with its own criterion.

### Integration / e2e / manual (only when justified)

- Integration needing a real database is not in CI: the `test` job in
  `.github/workflows/ci.yml` runs only `npx prisma generate` and
  `npm test`, with no database service. A check that needs live
  PostgreSQL or TMDB needs its requirement stated in its row first.
- There is no e2e runner in `package.json`. Reserve e2e/manual for
  failures unit tests cannot reach: real auth/session flow, routing,
  client `fetch` against a running route.
- Manual means: command (`npm run dev` per `package.json`), steps, and
  output. "Tested manually" with no command or output is not a check.
- Benchmark only when the criterion is a number (latency, TMDB call
  count): baseline first on the same machine/data, fixed method,
  distribution not one run, budget with unit and failure threshold.

## 3. Red first

1. Write the row, then the narrowest check.
2. Run it against the pre-change code:
   `npm test -- src/<path>/<name>.test.ts`
3. Confirm it fails for the intended reason (wrong status, wrong value).
   An import error or missing env is a broken check, not a red proof:
   fix the check until the failure is the criterion failing.
4. Make the smallest change that satisfies the criterion.
5. Re-run the single file, then the full suite and the gate (below).
6. If a check passes on the old code, sharpen it or say plainly that no
   red proof was possible (e.g. a pure refactor) and why.

### Red proof when the fix already exists (uncommitted)

Steps 1-3 assume the fix is not written yet. If it is already in the
tree uncommitted, get the red proof without losing work:

1. `git diff -- <fixed-file> > /tmp/opencode/<name>.patch`
2. `git checkout HEAD -- <fixed-file>` and run the single test file —
   confirm red for the intended reason, quote the failure lines.
3. `git apply /tmp/opencode/<name>.patch`, re-run the single test (green),
   then the full suite.
4. Prove the tree is intact: `git diff --stat` and the restored file's
   diff must match the state recorded before checkout (md5 or diff-stat
   comparison). If `git apply` fails, stop and report — do not improvise.

## 4. The gate (exact CI commands)

CI is 4 jobs on Node 20 (`.github/workflows/ci.yml`): lint, typecheck,
test, then build. Locally, run the same:

```bash
npm ci --legacy-peer-deps
npx prisma generate
npm run lint
npm run typecheck
npm test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres AUTH_SECRET=ci-test-secret-must-be-random-and-long-enough-12345 NEXTAUTH_SECRET=ci-test-secret-must-be-random-and-long-enough-12345 NEXTAUTH_URL=http://localhost:3000 TMDB_API_KEY=ci-test-key npm run build
```

- `npm run typecheck` already runs `prisma generate` and `next typegen`
  (`package.json`); the explicit `npx prisma generate` matches CI.
- Build uses only the dummy env above from `ci.yml`. No real `.env`,
  database, or TMDB key is needed for the gate.
- Baseline at time of writing: `npm test` is 114 tests in 14 files.
  Report the actual count from your run; it grows.

Repo traps:

- `npm run format:check` fails repo-wide (140 files at last count) and
  is not in CI.
  Do not gate a change on it. Format only touched files, with the same
  Prettier as the `format` script scoped down:
  `npx prettier --write <touched-file>`
- `npm run build` prints a pre-existing `middleware` to `proxy`
  deprecation warning on Next 16. A passing build with that warning is
  green; do not rename `middleware` without its own criterion and check.
- Env var names live in `.env.example`. Never put real secret values in
  tests, commands, or reports.

## 5. Blast radius

Before claiming done, list each surface and assign a check or explicitly
accept the risk in the report. Unlisted surfaces are unverified.

- **Callers / public contracts** - grep for the route, function, or prop
  before changing its contract. Example: `/api/library/save` is called
  from `src/components/library/LibraryContent.tsx` and
  `src/components/person/Filmography.tsx`, both with lowercase
  `'movie'`/`'tv'` entity types. A casing change there is blast radius.
- **Data on disk** - `prisma/schema.prisma`, migrations, generated
  client. The `WatchStatus` enum there (`WATCHED | WATCHING |
  WANT_TO_WATCH | DROPPED`, `prisma/schema.prisma:854`) is the source of
  truth for status validation. Match it; do not invent values.
- **Config / env** - `vitest.config.mts`, CI env in `ci.yml`, names in
  `.env.example`, Next config. A renamed env var breaks deploys, not
  tests.
- **External consumers** - TMDB API responses, NextAuth session shape,
  API status codes and JSON bodies other code reads.
- **i18n** - any new key goes in both `src/messages/en.json` and
  `src/messages/th.json`, or one locale breaks at runtime.
- **Performance / cost** - TMDB rate limiting (`src/lib/tmdb/`), sync
  jobs (`src/lib/ingestion/`): call counts and query counts are criteria
  only if measured (see Benchmark above).

## 6. Anti-patterns

- Tests written after the code to match it, instead of from the criterion.
- Mocking the subject under test (mock auth, DB, TMDB boundaries only).
- Copying logic into the test and testing the copy:
  `src/lib/rate-limit.test.ts` reimplements its limiter locally, so it
  cannot catch a regression in the real code. Import the real subject.
- Asserting a mock was called when the criterion is outward behaviour
  (status code, response body, saved value). Carve-out: when the saved
  value is only observable at a boundary (e.g. the argument passed to
  `upsertAnnotation`), asserting that boundary call's arguments IS
  asserting the outward saved value — state that reasoning in the row.
- "Tested manually" with no command, steps, or output.
- A test that needs a live DB, real `.env`, or TMDB key.
- Gating on repo-wide `format:check`, or treating the pre-existing
  `middleware`/`proxy` build warning as a failure.
- Comments that only narrate what the next line does, or restate a
  test name/assertion. A comment earns its place by stating why: a
  non-obvious constraint, a boundary-mock choice, a mutation/red-proof
  note, or a spec reference a future reader needs to avoid
  reintroducing the bug. Delete paraphrases; keep the why.
- Claims with no owner: every result names a file path, command, or
  output, or it did not happen.

## 7. Worked example

From the 2026-12-15 mission (row shape; the test itself is not included):

| Criterion | Failure it prevents | Check | Red proof | Command | Pass condition |
|---|---|---|---|---|---|
| `POST /api/library/save` rejects invalid `watchStatus` with 400 | Unvalidated cast reaches Prisma: unhandled 500 instead of a client error | Unit test of the route handler at `src/app/api/library/save/route.test.ts`, mocking only `auth`, `fetchOnMiss`, and `upsertAnnotation` | Same test fails against the pre-fix route: 500/200 instead of 400 | `npm test -- src/app/api/library/save/route.test.ts` | 400 JSON error; valid or missing `watchStatus` still defaults and saves |

Valid values come from `WatchStatus` in `prisma/schema.prisma:854`:
`WATCHED | WATCHING | WANT_TO_WATCH | DROPPED`.

## 8. Done means reported

Close a change with, per criterion: the row, the red result, the green
command and its actual output (test count), and each gate job's result
(lint / typecheck / test / build, pass or fail). Then state what was not
checked and any risk accepted from the blast-radius list. If a gate job
was not run, say so. "Done" without that list is a claim, not evidence.
