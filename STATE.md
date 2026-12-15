# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Correctness + i18n bundle DONE + reviewer PASS (after spelling fix, CEO-verified) — committing/pushing now. HEAD before: 8b7da95.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 96/build exit 0 (spelling follow-up: lint/typecheck/test re-run green). i18n parity CEO-verified: 523 leaf keys each locale, symdiff ∅.
- Blockers: none. Owed manual/live checks: profile/login/register TH+EN visuals + sign-out tap, failed-save visuals, sheet/episode UI, redesign M1–M12, B1 cache-hit years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in, TH copy native spot-check (new keys).

## Decisions (owner, 2026-12-15, applied/recorded)

- Sync-lock: single-running-globally (any fresh running blocks; only expired failed). DONE in correctness bundle.
- Null-status on create: default WANT_TO_WATCH (owner). DONE in correctness bundle (upsert create path only; explicit null still clears on update).
- Library overview: KEEP (list view renders it) — backdropPath/runtime dropped in B4.
- Copy-test interim: still ◆ undecided (delete recommended by QA; extraction later own bundle).

## Next backlog (priority order)

1. Test bundle (S/M): translation-sync.test.ts pure first (~7 its, zero mocks) → save 502/500/401 (+4 its) → i18n parity guard messages.test.ts (assert sets, 523 today) → library merge riders R1–R5 (existing harness; needs watchlist fixture + select-divergent fixture) → password roundtrip XS → sync-lock mixed fresh+expired case (invariant now decided+implemented) → watchDate rider bundle-only. Delete dead src/lib/rate-limit/middleware.ts with copy-test decision.
2. Perf B3 images (M, gated): ◆ smoke-test Vercel sin1 optimizer DNS → image.tmdb.org live first (unverified; TmdbImage comment cites server DNS failures, may be Docker-local). Then optimizer+remotePatterns (tmdb+youtube+google) vs custom TMDB srcset loader (call sites bake /w500/). Riders: right-size MediaCard w500→w342, list thumb w300→w185, TmdbImage unoptimized-after-spread, detail poster lazy (backdrop only eager).
3. Perf B5 detail slim (M): lean selects (translations w/o data Text; TV translations dropped entirely), take caps + count queries (gallery counts), recommendation backdropPath drop, ensureMediaCredits guarded (no-throw render + double-sync lock) before any revalidate, TV homepage/listing select trims + resolver iso/fast-path on listing/detail-rec calls.
4. P2 cleanup bundle: aria-pressed (LanguageSwitcher + CountryFilter toggles), remaining hardcoded strings (profile page DONE; listing/header/library DONE — remaining: root not-found/global-error/offline locale handling, API error bodies ◆), delete WatchlistButton.tsx + WatchStatusButton.tsx, .prettierrc dead key ◆ format-baseline decision, login-log getClientIp reuse (config.ts:109-111), country-badge blur spots, VideoList+CastList flip-guards, engines>=20.9 pin, proxy rename own change, sheet resize auto-close DONE, SearchBar dedupe defer, AnnotationProvider dead fallback deletion (optional), A3 ghost-session client termination (optional).
5. Decisions: ◆ PWA/SW strategy (--webpack vs Serwist vs drop next-pwa); prisma 7.10 dedicated bundle; next-pwa chain with PWA decision; Popular tier tiebreak/null-ordering data spot-check.

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n}/. CI green through 8b7da95 + B2/B4 pushes.
