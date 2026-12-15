# Mission: Verify PLAN.md + gate — 2026-12-15

## Goal

Verify PLAN.md (Merge Library + Watchlist, TMDB Search & Add-to-Library) item-by-item against the code on `main` @ `fd6d3a2`, run the full gate locally, fix the real gaps found, and re-check with an independent reviewer.

## Criteria vs evidence

| # | Criterion | Evidence | Verdict |
|---|---|---|---|
| 0 | Baseline gate green on untouched tree | CI steps mirrored locally: install (`npm ci --legacy-peer-deps`, 798 pkgs), prisma generate, lint, typecheck, test 40/40 (5 files), build (Next 16.3.1, 60/60 pages) — all exit 0 | PASS |
| 1 | `POST /api/library/save` accepts `MOVIE/movie/TV/tv`, validates `watchStatus` (400 invalid, default `WANT_TO_WATCH`), controlled 502/500 | `src/app/api/library/save/route.ts:29-37` casing normalization, `:46-55` enum validation, `:60-67` fetch catch → 502, `:76-90` upsert catch → 500; 401 preserved `:14-17` | PASS |
| 2 | `GET /api/library` status-filter leak, dedupe (any-status + cross-watchlist), sort, post-merge limit fixed | `src/app/api/library/route.ts:52-75` dedupe sets + synthetic gate, `:275-285` merged sort + `slice(0, limit)`; per-query `take` removed | PASS |
| 3 | `AddToLibraryButton` "Added!" reachable; visible add/change/remove errors | `src/components/library/AddToLibraryButton.tsx:106-111` success+timer, `:238-240` added label in badge branch, `:112-163` typed errors, `role="alert"` at `:202-206`,`:242-246` | PASS |
| 4 | `LibraryContent` visible search/save errors, no navigate on failure, clear-before-push, hardcoded strings → i18n en+th | `src/components/library/LibraryContent.tsx:167-198` error states, `:190-193` clear then push, `:301/:397` i18n keys; `en.json:193-199` ≡ `th.json:193-199` | PASS |
| 5 | Parsimony: 6 files only, minimal diff, no out-of-scope touches | `git diff --stat`: 6 files, 167+/47−; reviewer PASS (correctness/parsimony/product), ship-as-is | PASS |
| 6 | Gate green on final tree | lint, typecheck, test 40/40, build — all exit 0 (engineer re-run after last tweak) | PASS |

## Decisions recorded

- `entityType` casing normalized server-side (both spellings) instead of changing callers — internal lowercase callers keep working, PLAN-conformant uppercase clients no longer get 400.
- Detail-page button uses `/api/annotations` (PLAN §7), not `/api/library/save` (PLAN §5) — PLAN errata added; no code change.
- Button props are `{entityType, entityId}` with no `tmdbId` — correct by design (annotations need internal ids); PLAN errata added.
- Prettier: JSON files kept prettier-clean; TS files kept minimal hand-formatted (whole-file `--write` ballooned diff to 739 insertions on files already dirty at HEAD). Deviation accepted by reviewer under minimal-diff criterion; repo-wide `format:check` remains red (138 files) and is not in CI — needs a dedicated formatting-baseline decision.

## Not checked / open risks

- Runtime behaviour against real DB/TMDB/session was NOT exercised (no `.env`/DB in this environment; `db:push/migrate/seed` prohibited). Static + gate evidence only: save-route round-trips per casing, library status/dedupe/limit with real data, button click paths, and search/save failure paths in a browser all remain for a manual pass.
- Minor reviewer residuals (non-blocking, pre-existing or cosmetic): rating comparator NaN when both ratings null (stable sort keeps order sane); `auth()` outside try blocks in save route; stale `tmdbSaveError` banner can persist while typing a new query; "Added!" label can briefly show on add button if removed within 2s; `GET /api/library` still doesn't validate an invalid `status` enum.
- `format:check` red repo-wide (138 files) + invalid `ignorePatterns` in `.prettierrc`; Next 16 `middleware` → `proxy` deprecation warning at build; `npm audit` 34 vulnerabilities at install — all explicitly out of scope this round, each needs its own decision/PR.
- Local Node 26 vs CI Node 20.

## Files changed (uncommitted — commit is the user's call)

- `src/app/api/library/save/route.ts`, `src/app/api/library/route.ts`
- `src/components/library/AddToLibraryButton.tsx`, `src/components/library/LibraryContent.tsx`
- `src/messages/en.json`, `src/messages/th.json`
- This record + `PLAN.md` errata + `STATE.md` (CEO docs)

## Next

1. User reviews `git diff` and commits (6 code/i18n files + docs).
2. Manual runtime pass with real DB/TMDB (list in STATE.md).
3. Separate decisions: formatting-baseline PR + CI `format:check`, middleware→proxy migration, unused i18n keys / dead `WatchlistButton.tsx` cleanup, `AnnotationPanel` retirement (product call).
