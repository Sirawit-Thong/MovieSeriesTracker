# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: continue autonomously through all remaining backlog after each job.
- Active phase: Wave 3 library depth DONE + reviewer PASS (country-reset bug found+fixed+regression-tested) — committing/pushing now. NEXT automatic: Wave 4 episode tracking + admin audit log (schema-bearing).
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up open).
- Working on: nothing in flight after push except planned Wave 4 dispatch.
- Last gate: lint/typecheck/test 146/build exit 0; CEO re-ran library route tests 34/34 + verified fix line.
- Blockers: none for code. Prod DB schema apply for Wave 4 is OWNER step (db push / migrate with prod DATABASE_URL) — code must degrade gracefully before it.
- Owed manual checks: consolidated list in mission records (SW activation/offline, picker/share/date flows, admin Wave2 UI, closed-flag E2E, proxy smoke, detail caps visuals, retina, redesign M1-M12, B1 cache years, rating-survives-status, spoofed-header curl, banned curls/OAuth, deleted-user smoke, TH copy spot-check, Wave3 URL/back/stats/genre-sheet visuals).

## Queue (automatic order)

1. Wave 4a Episode tracking (schema): EpisodeWatch table (userId x tvSeriesId x season x episode unique, watchedAt), API toggle/list endpoints, TV detail SeasonList/EpisodeList toggles + season progress, scalar currentEpisode/status derivation sync with UserAnnotation, library scalar semantics preserved. Migration: repo has no prisma/migrations (db-push workflow) — deliver schema + hand-written migration SQL + DEPLOY.md owner apply step (prisma db push with prod env OR migrate deploy after baseline decision in-brief); code tolerates missing table (catch → treated empty, toggles error honestly until applied... decide in brief: read-tolerant, write errors surface).
2. Wave 4b Admin audit log (schema): AdminAuditLog table + logAdminAction helper wired into mutating admin routes (users role/ban/delete, media delete, watchlist delete, annotation delete, sync start/stop) + /admin/audit-logs page with filters (actor/action/target/date). Same migration/applicability handling as 4a — ship together, deploy step once.
3. Wave 5 discovery + a11y: movies/tv sorts (rating/year/title/popularity param), search error≠empty + retry, search type tabs + load-more paging (TMDB quota-aware), in-library badges on search cards, root error/offline pages locale-by-cookie, icon-button aria sweep remaining, DEPLOY.md Google-gate wording fix + CSV formula-prefix neutralization riders.
4. Final rescan + master manual-checks list to owner. Deferred forever unless reopened: SearchBar dedupe (documented rationale), Popular tiebreak DB spot-check (owner data), ghost-session client termination (server-side done; client status residue accepted).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch,serwist-sw,perf-b3-full,ghost-session,wave1a-public,wave2-admin,wave3-library}/. CI green through 9f90dda/f5481e5/35044ad pushes (latest runs in gh).
