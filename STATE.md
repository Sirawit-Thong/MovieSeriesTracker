# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: after each job finishes, continue autonomously through remaining backlog ("ถ้างานเสร็จให้ทำพีเจอร์ให้ครบได้ทั้งหมดเลย") — stop only at hardstops or owner-decision gates.
- Active phase: MEGA-BATCH done + reviewer PASS — committing in split commits + pushing now. HEAD before: b79352c (B3 riders). NEXT (automatic per standing instruction): Serwist follow-up bundle, then B3-full optimizer enable+live-verify loop, then remaining small items (SearchBar dedupe assessment, ghost-session, Popular tiebreak needs DB counts).
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up).
- Working on: nothing in flight after push except planned follow-up bundles above.
- Last gate: lint/typecheck/test 129/build exit 0 on mega tree; audit 34→3 (prisma upstream chain only). format:check red 140 (not in CI, untouched).
- Blockers: none. Owed manual/live checks: proxy prod smoke (banned 403/429/intl), detail-cap visuals, Prisma 7.10 adapter runtime, phone manifest check, B3 retina, redesign M1–M12, B1 cache-hit years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in, TH copy spot-check.

## Decisions applied this round

- PWA: Serwist @serwist/next cannot generate SW under Turbopack (webpack hook only, proven) → fallback executed: next-pwa removed, manifest/icons kept (home-screen app unchanged, no SW as today). Follow-up: Serwist configurator mode (Turbopack-supported) or prod `--webpack` build switch — try configurator first in follow-up bundle.
- Sync-lock single-global + null-status default WANT_TO_WATCH: already shipped in correctness bundle (recorded for continuity).

## Remaining backlog

1. Serwist real SW (next, automatic): try @serwist/next configurator mode keeping Turbopack build; runtime rules already designed in mega P6 (api NetworkOnly, RSC NetworkOnly, navigations NetworkOnly+offline fallback precache, images CacheFirst 30d, _next/static CacheFirst 1y, fonts SWR, skipWaiting+clientsClaim); proof = public/sw.js generated under DEFAULT build. Fallback if configurator fails: prod build switch to `next build --webpack` in package.json build script + vercel.json buildCommand (proven generation, slower build) — implement, gate, note CI time. Manual install/offline test owed post-deploy.
2. B3-full images (after Serwist, same standing instruction): enable optimizer (remotePatterns tmdb+youtube+google avatars, remove unoptimized pin from TmdbImage) → push → CEO live-curls /_next/image on prod → keep if 200s, revert commit if broken. Right-size riders already shipped (w342/w185).
3. Small follow-ups: SearchBar dedupe assessment (Header submit vs SearchBar debounce variants — do only if clean variant design emerges), ghost-session client termination (optional, risky session-callback semantics), Popular tier tiebreak/null-order DB spot-check (needs prod DB counts — owner data), tmdb/client catch-retry (deferred with proof-doubt, leave), root not-found/global-error/offline locale-by-cookie (owner chose cookie-read — implement small client text swap), AnnotationProvider dead-fallback already deleted in mega (verify no resurrect needed).
4. Manual-checks sweep (owner): one signed-in pass covering M1–M12 + B1/B2/B3/B5/correctness visuals listed in mission records.

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch}/. CI green through b79352c.
