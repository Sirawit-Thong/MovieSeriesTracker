# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Test bundle pushed (114 tests). Comment sweep DONE (91 files, comments-only diff CEO-verified) — committing/pushing now. HEAD before sweep: cf752ac/064436e + skill commit c5e3f4d.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). Tests-only bundle: no prod behavior change.
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 114/build exit 0 on sweep tree (CEO re-ran lint+test). format:check red 140 (not in CI, untouched — sweep deliberately did not reformat).
- Blockers: none. Owed manual/live checks: profile/login/register TH+EN visuals + sign-out, failed-save visuals, sheet/episode UI, redesign M1–M12, B1 cache-hit years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in, TH copy native spot-check.

## Next backlog (priority order)

1. Perf B3 images (M, gated): ◆ smoke-test Vercel sin1 → image.tmdb.org optimizer DNS live first (unverified; TmdbImage comment cites server DNS failures). Then optimizer+remotePatterns (tmdb + img.youtube.com + Google avatars) drop unoptimized, OR custom TMDB srcset loader rewriting size segment (call sites bake /w500/). Riders decision-independent: MediaCard w500→w342, library list thumb w300→w185, TmdbImage unoptimized-after-spread, detail poster lazy (backdrop only eager).
2. Perf B5 detail slim (M): lean selects (translations w/o data Text; TV translations dropped entirely — TvDetail renders none), take caps + COUNT queries for gallery/cast/videos (counts displayed), recommendation backdropPath drop, ensureMediaCredits guarded (no-throw in render + double-sync lock), TV homepage/listing select trims, revalidate only after guard.
3. P2 cleanup bundle (S): aria-pressed (LanguageSwitcher + CountryFilter toggles), remaining hardcoded strings (root not-found/global-error/offline locale handling ◆, API error bodies ◆), delete WatchlistButton.tsx + WatchStatusButton.tsx, .prettierrc dead key ◆ format-baseline decision bundled, login-log getClientIp reuse (config.ts:109-111), country-badge blur spots, VideoList+CastList flip-guards, engines>=20.9 pin, proxy rename own change (drop runtime:'nodejs', smoke auth/intl/rate-limit), SearchBar dedupe defer, AnnotationProvider dead fallback deletion (optional), A3 ghost-session client termination (optional follow-up), pendingEditKey Set-based guard (optional fast-follow from B4 review).
4. Rate-limiter extraction (own bundle, M): factory createRateLimiter in lib + middleware singleton + real-module tests (NextRequest constructibility verify first), replaces deleted copy-test's false confidence.
5. Decisions: ◆ PWA/SW strategy (--webpack spike vs Serwist vs drop next-pwa; SW absent since Turbopack default); prisma 7.10 dedicated bundle (build-time chain); next-pwa chain rides PWA decision; Popular tier tiebreak/null-ordering data spot-check (needs DB counts).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle}/. CI green through 82bd365 (49497706992).
