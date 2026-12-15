# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Perf B2 (MediaSection single-DOM + distinct Popular) DONE + reviewer PASS — committing/pushing now. HEAD before: 5372d25.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 84/build exit 0 on B2 tree. format:check red 140 (not in CI, untouched).
- Blockers: none. Owed owner/CEO live checks: B2 V5–V8 (img ≤120/locale, Popular≠Trending, 390px/≥1280px en/th matrix, cache hit), B1 cache-hit year rendering, redesign M1–M12 (ext M5/M8/M11), rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in.

## Next backlog (priority order)

1. Perf B4 library trim (S/M): Promise.all 3 serial queries (route.ts:58,68,79), skip dedupe query when no status filter, iso-filtered lean translation select in library route (+resolve-localized-titles done in B1 for homepage path), drop backdropPath/overview from library + TV selects (TV trim never happened), PAGE_SIZE now 50 (owner-set) — consider content-visibility:auto on cards, TMDB search seq/abort guard + savingTmdbId type-key fix (LibraryContent.tsx:~243-261,122). LibraryCard memo only if profile evidence demands.
2. Perf B3 images (M, gated): ◆ smoke-test Vercel sin1 → image.tmdb.org optimizer DNS first (unverified; TmdbImage comment cites server DNS failures — may be Docker-local). Then: optimizer+remotePatterns (tmdb + img.youtube.com + Google avatars) with unoptimized removed, OR custom TMDB srcset loader (call sites bake /w500/ — loader must rewrite segment or call sites refactor). Decision-independent riders: right-size MediaCard w500→w342, library list thumb w300→w185, TmdbImage unoptimized-after-spread 1-liner.
3. Test bundle (S/M): translation-sync.test.ts pure first (~7 its) → save 502/500/401 (+4 its) → i18n parity guard (408 keys) → library merge riders R1–R5 in existing harness → resolver collision already fixed+tested (correctness bundle) → password roundtrip XS → sync-lock rider ◆ (confirm single-running invariant) → watchDate rider bundle-only. Rate-limiter: ◆ delete copy-test now vs label (owner call); extraction own bundle later; delete dead src/lib/rate-limit/middleware.ts.
4. Perf B5 detail slim (M): take caps images/videos/cast, strip translations from client props post-localization, revalidate w/ ensureMediaCredits care.
5. Decisions: ◆ PWA/SW strategy (--webpack spike vs Serwist vs drop next-pwa; SW absent since Turbopack default); prisma 7.10 dedicated bundle (build-time chain, audit repair); next-pwa chain with PWA decision.
6. P2 cleanup (S bundle): aria-pressed (LanguageSwitcher + CountryFilter toggles — former types covered in redesign), hardcoded strings→i18n (Library No Image/Unknown keys, Header labels, MediaFilterBar Country label, profile page i18n M), delete WatchlistButton.tsx + WatchStatusButton.tsx, .prettierrc dead key, login-log getClientIp reuse (config.ts:109-111), country-badge blur spots, VideoList scroll flip-guard, Vercel Node pin engines>=20.9, sheet auto-close ≥md DONE (correctness bundle — remove from list), proxy rename own change, SearchBar dedupe defer, AnnotationProvider error-clear 1-liner + dead fallback deletion (optional from correctness review).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2}/. CI green through 5372d25 (49483445770).
