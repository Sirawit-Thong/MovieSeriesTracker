# State

- Updated: 2026-12-15
- Standing authorization (user): "Commit + push หลังจบงานทุกครั้งได้เลย" — CEO commits+pushes automatically after every completed+reviewed bundle; report hashes + CI result each time.
- Active phase: Library redesign (Direction A + H1–H3) DONE — reviewer PASS after 2 fix rounds, committing/pushing now. HEAD before this bundle: 9f90dda.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). Redesign goes live on push.
- Working on: nothing in flight after push. Owed owner manual checks M1–M12 (extended M5 clear-all activation, M8 failure-injected load-more on >100-item account, M11 Thai-script title sort) + earlier smoke checks (rating-survives-status, spoofed-header curl, banned curls, banned OAuth first sign-in).
- Last gate: lint/typecheck/test 77/77/build exit 0 on redesign tree (engineer, after round-2 fixes). format:check red 140 files (not in CI, untouched).
- Blockers: none.
- Next action: backlog by priority — (1) test bundle: translation-sync.test.ts first (pure, 23 call sites), then save 502/500 cases, i18n parity, password roundtrip, sync-lock rider; (2) auth() sweep ~14 sites + lib/admin helper → JSON 500; (3) decisions: PWA/SW strategy (webpack flag vs replace next-pwa vs drop claim), prisma 7.10 dedicated bundle, AnnotationPanel merge/retire (product); (4) P2 cleanup: aria-pressed, mobile sign-out on profile, hardcoded strings→i18n (Library noImage key), dead WatchlistButton delete, .prettierrc dead key delete, TmdbImage unoptimized-after-spread, Vercel Node pin, sheet auto-close on ≥md, proxy rename opportunistically. Rate-limiter extraction deferred (delete-or-label copy-test interim).

## Evidence

- docs/missions/2026-12-15-library-redesign/{spec.md,final.md} — spec 12 decisions, §13 criteria PASS, review rounds 1-3.
- Prior missions: verify-plan, annotations-wipe, security-validation, deps-bundle1 (all in docs/missions/). CI green through 19c7bcf; Bundle 1 CI 49457460170 green.
