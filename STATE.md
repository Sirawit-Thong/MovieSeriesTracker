# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: continue autonomously through all remaining backlog after each job.
- Active phase: Wave 4 (episode tracking + admin audit) DONE, reviewer issues fixed, CEO suite re-run 168 green — committing/pushing now. NEXT automatic: Wave 5 discovery + a11y/root-pages.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up open). Wave 4 code live on push; new DB tables dormant until OWNER runs `npx prisma migrate deploy` with prod DATABASE_URL (code tolerates missing tables).
- Working on: nothing in flight after push except planned Wave 5 dispatch.
- Last gate: lint/typecheck/test 168/build exit 0. format:check red 140 (not in CI, untouched).
- Blockers: none for code. Owed manual checks consolidated in mission records (SW browser, picker/share/date, admin Wave2 UI, episode toggles incl soft tv→tv nav + context freshness, audit page, proxy smoke, detail caps visuals, retina, redesign M1–M12, B1 cache years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, deleted-user smoke, TH copy spot-check).

## Queue (automatic order)

1. Wave 5 discovery + a11y (S/M): movies/tv sorts (rating/year/title/popularity param) + year/rating filter params where query supports; search error≠empty + retry state, type tabs, load-more paging (TMDB quota-aware — cache/rate-limit exists), in-library badges on search cards (batch annotation lookup in search API for logged-in); root not-found/global-error/offline locale-by-cookie (client text swap); icon-button aria sweep remaining (library stars/remove/dismiss, filmography bookmark, scroll arrows, watchlist remove, header mobile close + user-menu aria-expanded, SeasonList expand aria-expanded, UserNotes toggle, AddToLibrary dropdown aria-haspopup/expanded, library select labels); DEPLOY.md Google-gate wording precision + CSV formula-prefix neutralization riders; Popular tier tiebreak/null-ordering needs DB spot-check (owner counts — list query in final report).
2. Final rescan (reviewer+qa) after Wave 5, then consolidated manual-checks master list to owner. Deferred documented: SearchBar dedupe, ghost-session client termination (server-side done), Serwist configurator speed migration (webpack works; configurator proven generation but needs layout/build changes — optional), tmdb/client catch-retry (proof-doubt deferral).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch,serwist-sw,perf-b3-full,ghost-session,wave1a-public,wave2-admin,wave3-library,wave4-episodes-audit}/. CI green through e831db2 + f5481e5 pushes.
