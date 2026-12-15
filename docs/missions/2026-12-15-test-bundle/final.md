# Mission: Test bundle — coverage for previously untested behavior — 2026-12-15

## What shipped (tests-only + 2 deletions)

| # | File | Coverage added |
|---|---|---|
| T1 | NEW `src/lib/ingestion/translation-sync.test.ts` (7 its, zero mocks) | exact locale, stored th-TH prefix match, cross-field name↔title both ways, en-fallback incl. en cross-match, fallback param/default-null/empty fallthrough, bad-JSON fallthrough, parseTranslationData valid/null/empty/garbage |
| T2 | `src/app/api/library/save/route.test.ts` +4 (now 8) | fetchOnMiss reject→502, resolve null→502, upsert reject→500, auth null→401 (boundaries uncalled), exact error bodies |
| T3 | NEW `src/messages/messages.test.ts` (1 it) | en/th leaf-key set parity (523=523 at write time; count unasserted), mutation red naming missing key |
| T4 | `src/app/api/library/route.test.ts` +5 merge riders (now 26 runtime) | status gate for synthetics, any-status dedupe (select-divergent fixture), cross-watchlist dedupe first-wins, country-before-total incl. synthetics, null-session 401 no-Prisma |
| T5 | NEW `src/lib/auth/password.test.ts` (3 its, real bcryptjs, 2 hashes) | roundtrip true/false, fresh hash differs + verifies |
| T6 | `src/lib/ingestion/sync-lock.test.ts` +1 (now 23) | mixed fresh(other-entity)+expired rows → null, create uncalled, expired NOT failed while fresh exists |
| T7 | `src/app/api/annotations/route.test.ts` +2 (now 7) | watchDate explicit-null clears ('watchDate' in payload), valid ISO → Date instance |
| T8 | DELETED `src/lib/rate-limit.test.ts` (copy-test decoration), `src/lib/rate-limit/middleware.ts` (dead duplicate, zero importers re-grepped pre-delete) | `src/lib/rate-limit/` now contains only live get-client-ip + its test |

## Evidence

- Mutation reds quoted per item (temporary prod edits restored via git checkout, tree verified clean): T1 prefix/cross/en-fallback/parse-catch deletions each red their case; T2 catch-drop throws out, null-guard-drop 500≠502; T3 deleted leaf named in failure; T4 gate-removal/dedupe-from-filtered/seen-set-drop/pre-filter-total each red; T6 fresh-guard removal red.
- Gate: per-file greens + full suite **114/114 (14 files)** — CEO independently re-ran `npm test` post-report: 114 passed. Lint/typecheck exit 0 (qa-tester). No production files changed (git status: tests + 2 deletions only).
- Count math: 96 baseline −5 copy-test +23 new = 114.

## Not checked

- No production behavior changes, so no build/manual rows needed. Rate-limiter extraction (real applyRateLimit → lib + tests) remains a separate future bundle; copy-test deletion was the interim honesty fix (owner standing instruction followed QA recommendation).

## Next

STATE.md backlog: B3 images (DNS smoke gate) → B5 detail slim → P2 cleanup → PWA/prisma decisions.
