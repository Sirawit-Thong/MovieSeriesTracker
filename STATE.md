# State

- Updated: 2026-12-15
- Active phase: all queued work DONE, reviewed, and COMMITTED locally by CEO at user authorization (4 commits on main, NOT pushed — Vercel deploys on push). Nothing in flight.
- Production: LIVE https://movie-series-tracker.vercel.app/ — single-user intent, public sign-up open. NOTHING in this tree is live until pushed.
- Working on: nothing. Modified tracked (9): PLAN.md, api/annotations/route.ts, api/library/route.ts, api/library/save/route.ts, layout/LanguageSwitcher.tsx, library/AddToLibraryButton.tsx, library/LibraryContent.tsx, messages/en.json, messages/th.json. Untracked: .opencode/skills/testing/, STATE.md, docs/missions/2026-12-15-verify-plan/ + 2026-12-15-annotations-wipe/, api/annotations/route.test.ts, api/library/save/route.test.ts.
- Last gate: lint + typecheck + test 46/46 (7 files) + build all exit 0 on final tree (incl. both new test files; build warning = pre-existing middleware→proxy only). format:check red repo-wide (140 files, not in CI) — untouched by design.
- Blockers: none. Owed post-deploy checks (user, on live site): (1) P0 smoke — set rating, change status, rating survives (and vice versa); (2) flag-only header — desktop+mobile show 🇺🇸/🇹🇭 only, active pill correct, switching routes, SR name still "EN: English"/"TH: ไทย".
- Next action: user pushes main when ready (deploys to Vercel), runs the two post-deploy smoke checks (P0 rating-survives-status-change; flag-only header), then picks next backlog bundle (P1 list below).
- Open questions / backlog: P1 = banned-API 403 (middleware.ts:75), GET /api/library param validation, library-merge tests QA rows 1-5 (src/app/api/library/route.test.ts), npm audit triage (critical: next, cross-spawn; `latest` tags), save-route 502/500/401 tests. P2 = stale tmdbSaveError banner, Added! relabel, title-sort-by-id, middleware→proxy (drop runtime:'nodejs'), .prettierrc ignorePatterns delete, dead WatchlistButton + unused i18n keys, hardcoded strings→i18n, SearchBar dedupe, AnnotationPanel merge (product), mobile header menu, rate-limit IP trust (host-dependent), library pagination (low: single-user), test coverage auth/password + translation-sync.

## Evidence

- docs/missions/2026-12-15-verify-plan/final.md — PLAN audit + 4 fixes + reviewer PASS.
- docs/missions/2026-12-15-annotations-wipe/final.md — P0 red→fix→gate→reviewer PASS.
- Flag-only: LanguageSwitcher diff 1+/2−, aria-hidden flag span, gate green (engineer report, CEO-verified diff). Browser check pending deploy (stated, not claimed).
