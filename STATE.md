# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Perf B3 riders + tier/placeholder tests DONE + reviewer PASS — committing/pushing now. HEAD before: 3254a43 (+ skill commit c5e3f4d).
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 120/build exit 0. CEO verified messages JSON diff empty (mutation restored) + diff scope = 7 files + 1 new test.
- Blockers: none. Owed manual checks: B3 retina sharpness (detail poster/home grid), profile/login/register TH+EN visuals + sign-out, failed-save visuals, sheet/episode UI, redesign M1–M12, B1 cache-hit years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in, TH copy native spot-check.

## Next backlog (priority order)

1. Perf B5 detail slim (M): lean selects — translations without `data` Text (MovieDetail chips need only id/name/englishName/iso6391; TV page needs rows server-side for localized fields but ships none to client — lean select, don't drop fetch); take caps images/videos/cast WITH count queries (MediaGallery counts from full arrays today); recommendation backdropPath drop (type-only); ensureMediaCredits guarded (catch-all exists downstream media-credit-sync.ts:249-255; counts unguarded :268-271 + double-sync race — no-throw in render + lock); person page unguarded Promise.all (syncPersonCredits rejection 500s page :63-76 — guard); TV homepage/listing select trims (backdrop+overview still shipped, unused by cards) + resolver iso/fast-path on listing/detail-rec calls; revalidate only after guards. Tier tests now protect media-queries during trims.
2. P2 cleanup bundle (S): aria-pressed (LanguageSwitcher + CountryFilter toggles — needs-fix-first before manual), delete WatchlistButton.tsx + WatchStatusButton.tsx (zero importers), stale SQLite comment person-sync.ts:35 + prisma.config.ts:7 file:./dev.db fallback fix (pair), CastList scroll selector bug (:scope>div vs <a> children — scroll amount always fallback), tmdb/client dead catch-retry verify intent (429 handled in-try; catch '429' unreachable), backdrop-blur residue spots, VideoList+CastList flip-guards, login-log getClientIp reuse (config.ts:109-111), engines>=20.9 pin, proxy rename own change (drop runtime:'nodejs', smoke auth/intl/rate-limit), root not-found/global-error/offline EN strings ◆ locale decision, SearchBar dedupe defer.
3. Rate-limiter extraction (M, own bundle): factory createRateLimiter({now,limits,defaultLimit,sweepThreshold}) in src/lib/rate-limit/ + middleware singleton (call site unchanged), ~9 its (429 headers frozen clock, per-IP/path keying, vercel-pref integration, reset boundary, register limit pin, sweep via size()); NextRequest constructibility proven by QA smoke; do NOT rename proxy in this bundle.
4. Perf B3-full (gated): ◆ live smoke-test Vercel sin1 optimizer → image.tmdb.org DNS first (unverified; TmdbImage comment intact at TmdbImage.tsx:3-8 is the only record). If OK: optimizer+remotePatterns (tmdb+youtube+google avatars) + drop unoptimized pin; else custom TMDB srcset loader rewriting size segment (call sites bake /wNNN/). Riders already shipped (w342 cards/search/detail poster, w185 list thumbs).
5. Decisions: ◆ PWA/SW strategy (--webpack spike vs Serwist vs drop next-pwa; SW absent since Turbopack default, manifest/icons only); prisma 7.10 dedicated bundle (build-time chain, 5 high audit); next-pwa chain rides PWA decision; Popular tier null-ordering DB spot-check (needs live counts).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders}/. CI green through c5e3f4d (49507401102).
