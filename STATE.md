# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: after each job, continue autonomously through remaining backlog — stop only at hardstops/owner decisions/live breakage.
- Active phase: B3-full optimizer LIVE-VERIFIED on production (CEO curl: /_next/image 200 resized 16.8KB, /sw.js 200 43,956B) — docs commit+push now. HEAD: a68fa61 code.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). Serwist SW live; image optimizer live.
- Working on: nothing in flight after docs push except automatic small follow-ups below.
- Last gate: lint/typecheck/test 129/build (webpack) exit 0 local + CI in progress on a68fa61 at checkpoint. format:check red 140 (not in CI, untouched).
- Blockers: none. Owed manual checks (owner, one signed-in pass): SW registration+offline (DevTools), Google avatar via optimizer (Header/profile), detail-cap visuals, proxy smoke, redesign M1–M12, B1 cache-hit years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in, TH copy spot-check, retina poster sharpness.

## Remaining queue (automatic, in order)

1. SearchBar dedupe assessment: Header inline search (submit behavior ×2 desktop/mobile) vs SearchBar component (debounce, search page) vs LibraryContent inline TMDB search (debounce+save flow). Design variants only if clean; else defer with documented reason (reviewer deferred twice — do not force).
2. Ghost-session client termination (optional, A3 follow-up): assess session-callback null-return safety from shipped NextAuth docs; implement only if clearly safe, else defer documented.
3. Popular tier tiebreak/null-ordering: needs prod DB spot-check (NULL voteCount/voteAverage populations) — cannot from here; list for owner (one SQL count query result requested at final report).
4. Final rescan (reviewer+qa) after above settles, then manual-checks master list to owner.

## Decisions applied

- PWA: real SW via Serwist webpack classic (configurator proven but needs layout provider + extra deps; webpack chosen, build ~57s). Manifest/home-screen unchanged.
- Sync-lock single-global; null-status create-default WANT_TO_WATCH; library overview kept; copy-test deleted (test bundle); POPULAR distinct via tiered voteCount excluding trending.

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch,serwist-sw,perf-b3-full}/. CI green through 1f109bd (49525884838); a68fa61 CI in progress at checkpoint.
