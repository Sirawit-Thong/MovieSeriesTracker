# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: after each job, continue autonomously through remaining backlog ("ถ้างานเสร็จให้ทำพีเจอร์ให้ครบได้ทั้งหมดเลย") — stop only at hardstops/owner decisions/live breakage.
- Active phase: Serwist real SW DONE + reviewer PASS — committing/pushing now. NEXT automatic: B3-full optimizer enable → push → CEO live-verify loop (curl /_next/image on prod; revert commit if broken).
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). SW goes live on push (webpack build now).
- Working on: nothing else in flight after push.
- Last gate: lint/typecheck/test 129/build (webpack) exit 0; sw.js 43,956B/90 precache entries proven; smoke /sw.js+/manifest+/offline 200. format:check red 140 (not in CI, untouched).
- Blockers: none. Owed manual checks: SW browser registration+offline (DevTools), proxy prod smoke, detail-cap visuals, Prisma 7.10 runtime, B3 retina, redesign M1–M12, B1 cache-hit years, B2 V5–V8, rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in, TH copy spot-check.

## Next backlog (automatic order)

1. B3-full optimizer: remove TmdbImage unoptimized pin, add images.remotePatterns (image.tmdb.org, img.youtube.com, lh3.googleusercontent.com — verify every external image host via grep first), keep sizes already at call sites; build gate; CEO commits+pushes then curls live `/_next/image?url=<tmdb w342 poster>&w=256&q=75` expecting 200 optimized image — if 500/DNS fail, CEO git-reverts that commit immediately and reports (optimizer stays off, riders remain). Note: SW images CacheFirst rule also covers optimizer responses (/_next/image same-origin).
2. SearchBar dedupe assessment (Header inline submit ×2 vs SearchBar debounce — variants design; do only if clean, else defer with reason).
3. Ghost-session client termination (optional; session callback semantics risk — assess, only if safe pattern exists in shipped NextAuth docs).
4. Popular tier tiebreak/null-ordering: needs prod DB spot-check (owner counts) — cannot do from here; list for owner.
5. Final rescan + manual-checks master list for owner (one signed-in pass covering all owed items).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch,serwist-sw}/. CI green through 431715a + mega 49522296417.
