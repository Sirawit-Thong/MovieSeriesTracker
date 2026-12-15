# Mission: P1 security + validation bundle — 2026-12-15

## Scope shipped (uncommitted at time of writing)

| # | Change | Evidence |
|---|---|---|
| A | Banned sessions blocked from non-auth `/api/*` with 403 JSON in middleware; `/api/auth/*` stays reachable (sign-out works); page redirect unchanged | Predicate `src/lib/auth/api-access.ts:4-9`, wired `src/middleware.ts:78-80` after rate-limit, before `/api` early-return; 7 unit tests |
| B | Rate-limit client IP preference: `x-vercel-forwarded-for` → `x-real-ip` → `x-forwarded-for` → `'anonymous'` | Pure helper `src/lib/rate-limit/get-client-ip.ts:5-18`, call site `middleware.ts:34`, limiter logic untouched; 7 unit tests |
| C | `GET /api/library` validates `entityType` (MOVIE\|TV) and `status` (WatchStatus enum) → 400 JSON before any Prisma call (PERSON/lowercase rejected; empty string = absent, preserved) | `src/app/api/library/route.ts:31-47` before first prisma call `:57`; 6 tests in new `route.test.ts` |
| D | `auth()` rejection → 500 JSON `{error:'Internal server error'}` on library GET + save POST (null session still 401) | `library/route.ts:19-27`, `save/route.ts:14-22`; auth-reject tests both files |
| E | jwt callback: DB banned/role refresh now also runs on initial sign-in (any provider) — fixes first OAuth session defaulting `banned=false` | `src/lib/auth/config.ts:154-155` (`else if` → `if`); no unit test (callback inline) — reviewer traced line-by-line, accepted fail-closed (same await already ran every subsequent jwt call) |

## Criteria vs evidence

| Criterion | Check | Verdict |
|---|---|---|
| Banned → 403 on `/api/library` etc.; auth endpoints reachable; anon → route 401 | Predicate unit tests + middleware wiring inspection (reviewer) | PASS |
| Spoofed XFF no longer wins when vercel header present | `get-client-ip` unit tests (preference/fallback/trim/empty) | PASS (unit); prod header behavior owed live curl |
| Invalid library params → 400, prisma uncalled | Red first (`200≠400`) → green; assert `findMany` uncalled | PASS |
| auth() throw → 500 JSON (not HTML throw) | Red first (throw) → green tests both routes | PASS |
| Full gate | lint/typecheck/build exit 0; tests 67/67 (46 + 21 new) | PASS (engineer-run; reviewer did not re-run) |

Reviewer verdict: **PASS, no must-fix.** Non-blocking test gaps noted: bare `/api` & `/api/auth` predicate edges, empty-string library params, null-session 401 cases, middleware ordering integration, jwt callback.

## Not checked / owed after deploy (live Vercel)

1. Rate-limit header trust: curl a limited route (`/api/auth/register` or `/api/search`) with spoofed `x-forwarded-for` / `x-vercel-forwarded-for` — confirm edge-set values win and limits engage.
2. Banned-session curls: `/api/library` → 403; `/api/auth/session` + signout reachable; page → login redirect.
3. Banned Google OAuth first sign-in → first session already `banned=true` (no one-request lag).
4. Runtime Prisma/session behavior generally (no DB in this env).

## Decisions

- Predicate blocks `startsWith('/api/')` excluding `/api/auth/` (bare `/api/auth` blocked — no real endpoint there; custom profile/register/password routes under `/api/auth/` remain reachable to banned sessions — accepted, narrowing is a future CEO call).
- E ships untested-by-unit but line-traced: failing sign-in on DB outage is safer than re-issuing `banned=false` sessions.
- Limiter extraction (`applyRateLimit` → lib + real-module tests, retire copy-test) deferred to its own mission (QA R2); dead `src/lib/rate-limit/middleware.ts` untouched.
- Remaining ~19 `auth()` sites still propagate throws — follow-up sweep, out of scope.

## Files

Modified: `src/middleware.ts`, `src/lib/auth/config.ts`, `src/app/api/library/route.ts`, `src/app/api/library/save/route.ts`, `src/app/api/library/save/route.test.ts`
New: `src/lib/auth/api-access.ts` (+test), `src/lib/rate-limit/get-client-ip.ts` (+test), `src/app/api/library/route.test.ts`

## Next

Commit (CEO on user word) → push → live curl checks above. Backlog order in STATE.md: deps pin+next upgrade PR → library data-trust → test bundle (merge cases in new route.test.ts harness, save 502/500) → AnnotationPanel → P2 cleanup.
