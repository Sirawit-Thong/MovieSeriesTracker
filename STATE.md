# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: continue autonomously through all remaining backlog after each job ("ถ้างานเสร็จให้ทำพีเจอร์ให้ครบได้ทั้งหมดเลย").
- Active phase: Wave 1 DONE — public quick wins pushed (f5481e5: watchlist picker/nav, genre+collection fixes, watch-date, share) and Serwist configurator DONE (Turbopack SW, precache-duplicate blocker fixed+verified) — committing/pushing Serwist now. NEXT automatic: Wave 2 admin quick wins + registration env-flag (owner: signup stays OPEN by default).
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after Serwist push except planned Wave 2 dispatch.
- Last gate: lint/typecheck/test 129/build exit 0 on Serwist tree; sw.js 39,297B/44 precache entries no duplicates (CEO parser spot-check).
- Blockers: none. Owed manual checks: list in docs/missions/2026-12-15-ghost-session/final.md STATE predecessor + mission records (SW browser activation/offline, picker flows, share, date input, profile TH sign-out, redesign M1–M12, B1 cache-hit years, B2 V5–V8, B3 retina, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in + deleted-user smoke, TH copy spot-check).

## Remaining queue (automatic order)

1. Wave 2 admin quick wins (S): homepage cache tags + revalidateTag on sync completion (admin sync + legacy sync routes), sync status elapsed/heartbeat visibility, sync-history status/entity/date filters + details display + rerun button, users banned filter + per-user counts/last-login, media stale filter/sort + per-row resync (admin-only button; public SyncButton silent-fail for non-admins noted), dashboard failed-sync 7d count, delete dead /api/admin/stats, CSV exports (login-logs, sync-logs), registration env flag ALLOW_REGISTRATION (default open; gate credentials register + Google NEW-user signIn gate — verify adapter timing in shipped @auth/core before implementing; never gate existing-user login), break-glass password-recovery doc in DEPLOY.md.
2. Wave 3 library depth (M): genre/year/rating-min filters (API+UI), date-added/release-date sorts, URL-persisted filter state (migrate country localStorage→URL), stats strip (counts/mean rating/episodes/top genres via new /api/library/stats).
3. Wave 4 episode tracking + admin audit log (schema): EpisodeWatch table + toggles on TV detail (SeasonList/EpisodeList) + scalar sync derivation + migration files (repo has NO migrations dir yet — check db-push vs migrate workflow; prod apply step must be explicit for owner or buildCommand migrate deploy decided then); AdminAuditLog table + writes on mutating admin routes + admin page filters. Separate commits, reviewer scrutinize authz/schema.
4. Wave 5 discovery + a11y: movies/tv sorts (rating/year/title), search error≠empty + retry, search type tabs + load-more (TMDB quota-aware), in-library badges on search cards, aria-pressed remaining (done mostly), icon-button aria labels sweep, root error/offline pages locale-by-cookie (owner chose), SearchBar dedupe STAYS deferred (documented), ghost-session DONE.
5. Final rescan (reviewer+qa) + consolidated manual-checks list to owner.

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch,serwist-sw,perf-b3-full,ghost-session,wave1a-public,serwist-configurator}/. CI green through f5481e5 push (check latest run on push).
