# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Perf B4 DONE + reviewer PASS — committing/pushing now. HEAD before: 741b145.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 89/build exit 0 on B4 tree. format:check red 140 (not in CI, untouched).
- Blockers: none. Owed manual checks: B4 inline-edit/TMDB-race/content-visibility browser pass; B2 V5–V8; B1 cache-hit years; redesign M1–M12; rating-survives-status; spoofed-header curl; banned curls; banned OAuth first sign-in.

## Next backlog (priority order)

1. Correctness small bundle (decisions already made by owner): sync-lock single-running-globally (any fresh running blocks; only expired failed — fix sync-lock.ts:26-45 + rider tests) + null-status default WANT_TO_WATCH on annotation upsert-create (badge/filter consistency) + deleted-user JWT expiry (config.ts:155-164 null branch) + AnnotationProvider error-clear on successful mutation (1-liner) + pendingEditKey functional clear (4 finally blocks, from B4 review fast-follow) + episode-auto-status filter-removal parity (decide in bundle: mirror updateStatus removal).
2. Test bundle: translation-sync.test.ts pure first (~7 its) → save 502/500/401 (+4) → i18n parity (409 keys today, assert sets) → library merge riders R1–R5 (existing harness needs watchlist + select-divergent fixtures) → password roundtrip → sync-lock acquire/finish rider (after #1 invariant lands) → watchDate rider bundle-only. ◆ copy-test: delete src/lib/rate-limit.test.ts recommended (undecided) + delete dead src/lib/rate-limit/middleware.ts; limiter extraction own bundle later.
3. Perf B3 images (M, gated): ◆ smoke-test Vercel sin1 → image.tmdb.org optimizer DNS first (live, CEO run via curl to /_next/image after enabling? — do a throwaway probe route/config only in prod-safe way owner approves, or infer from existing deployment evidence). Then optimizer+remotePatterns(tmdb+youtube+google avatars) drop unoptimized, OR custom TMDB srcset loader rewriting size segment (call sites bake /w500/). Riders: MediaCard w500→w342, list thumb w300→w185 (per-view), TmdbImage unoptimized-after-spread, detail poster lazy (hero backdrop only eager).
4. Perf B5 detail slim (M): lean selects (translations w/o data Text; TV translations dropped entirely), take caps + count queries (gallery counts), recommendation backdropPath drop, ensureMediaCredits guarded (no throw in render; double-sync lock), revalidate after.
5. P2 cleanup bundle: aria-pressed (LanguageSwitcher + CountryFilter toggles), hardcoded strings→i18n (Library No Image/Unknown, Header, MediaFilterBar Country label, listing pages, profile page M), delete WatchlistButton.tsx + WatchStatusButton.tsx, .prettierrc dead key, login-log getClientIp reuse, country-badge blur spots, VideoList+CastList flip-guards, engines>=20.9 pin, proxy rename own change, sheet auto-close done, SearchBar dedupe defer, ◆ PWA/SW strategy + prisma 7.10 dedicated bundle.

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4}/. CI green through 741b145 (49484577746 B2; 49483445770 PAGE_SIZE50).
