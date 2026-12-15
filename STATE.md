# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Correctness bundle DONE + reviewer PASS — committing/pushing now. HEAD before: b8a337a.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 84/84/build exit 0 on correctness tree. format:check red 140 (not in CI, untouched).
- Blockers: none. Owed owner manual checks: correctness bundle UI pass (failed-save visuals, add/status/remove sync, sign-out tap-through incl. /th, sheet resize auto-close), redesign M1–M12 (ext M5/M8/M11), B1 cache-hit year rendering, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in.

## Next backlog (priority order)

1. Perf B2 MediaSection unify (M) — decisions owed: ◆ Popular sections (identical data to Trending — drop or keep duplicate cards in unified DOM?) ◆ mobile layout (2-col grid keep vs horizontal scroll like desktop). CSS-only unify recommended.
2. Test bundle (S/M): translation-sync.test.ts pure first (~7 its) → library merge riders R1–R5 (status gate, any-status dedupe w/ select-call fixture, cross-watchlist, country-before-total, null-session 401) → i18n parity (408 keys today) → password roundtrip → sync-lock rider ◆ (confirm single-running invariant first) → watchDate rider bundle-only. Rate-limiter copy-test: ◆ delete now (recommended) vs label; extraction later own bundle; delete dead src/lib/rate-limit/middleware.ts.
3. Perf B4 library trim (S/M): parallelize 3 serial queries, skip dedupe query w/o status filter, iso-filtered lean translations in library route, drop backdropPath/overview from TV selects, PAGE_SIZE 100→60, TMDB search seq/abort guard + savingTmdbId type-key fix, content-visibility cards.
4. Perf B3 images (M, gated): ◆ Vercel sin1 optimizer DNS smoke first → optimizer+remotePatterns(all hosts) vs custom TMDB srcset loader; riders: right-size w500→w342/w300→w185, TmdbImage unoptimized-after-spread.
5. Perf B5 detail slim (M): take caps, strip translations from client props, revalidate w/ ensureMediaCredits care.
6. Decisions/follow-ups: ◆ PWA/SW strategy (--webpack vs Serwist vs drop next-pwa); prisma 7.10 dedicated bundle; AnnotationProvider error-clear 1-liner + delete dead fallback paths (optional); Vercel Node pin engines>=20.9; aria-pressed (LanguageSwitcher + CountryFilter toggles); hardcoded strings→i18n (Library noImage/unknown keys, Header labels, profile page i18n M); delete WatchlistButton.tsx + WatchStatusButton.tsx; .prettierrc dead key; login-log getClientIp reuse (config.ts:109-111); country-badge blur spots; VideoList scroll flip-guard; proxy rename own change post-16.5 (drop runtime, smoke auth/intl/rate-limit).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle}/. CI green through b8a337a (49463067704).
