# State

- Updated: 2026-12-15
- Active phase: Bundle 1 (deps) DONE + reviewer PASS — uncommitted (4 files) on top of pushed 19c7bcf. Awaiting user commit/push word. Nothing in flight.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). Bundle 1 not live until pushed (then Vercel switches to `npm ci`).
- Working on: nothing. Modified: package.json, package-lock.json, vercel.json, next.config.mjs (+ this STATE.md, + docs/missions/2026-12-15-deps-bundle1/).
- Last gate: npm ci / lint / typecheck / test 67/67 / build (Next 16.5.1) all exit 0 locally; prior commit CI green. format:check red 140 (not in CI, untouched).
- Blockers: none. Owed live checks (owner): earlier smoke checks (rating-survives-status, flag header, spoofed-header curl, banned curls, banned OAuth first sign-in) + after Bundle 1 deploy: generic detail-page/auth smoke on Next 16.5.
- Next action: user word → CEO commits Bundle 1 (code/config commit + docs commit) and pushes if authorized. Then Bundle 2 library data-trust (error-not-empty state+retry, limit/total contract, real title sort, stale banner clear). Queued decisions: PWA/SW strategy (next build --webpack vs replace next-pwa vs drop claim — SW absent in prod since Next 16 Turbopack default, A/B-proven pre-existing); prisma 7.10.1 dedicated bundle; Vercel Node pin (≥20.9 floor, currently unpinned); TmdbImage unoptimized-after-spread one-liner.

## Evidence

- docs/missions/2026-12-15-deps-bundle1/final.md — steps A–E, reviewer PASS, audit 34→15 (criticals cleared; remaining = prisma chain ×5H + next-pwa chain ×3H/×7M, build-time only; nested-major correction noted: minimatch 10→11 + ajv-formats 3 nested, dev-only LOW accepted).
- Prior: verify-plan / annotations-wipe / security-validation mission records. CI green on 17b7fbd and 19c7bcf.
- Backlog detail (from 2026-12-15 rescan): Bundle 2 library data-trust → Bundle 3 tests (translation-sync first, then library merge harness cases, save 502/500, i18n parity, password) + auth sweep + rate-limiter extraction later → P2 cleanup (aria-pressed, mobile sign-out on profile, hardcoded strings incl. Library noImage key, dead WatchlistButton/.prettierrc key, AnnotationPanel decision, proxy rename after bump, SearchBar defer).
