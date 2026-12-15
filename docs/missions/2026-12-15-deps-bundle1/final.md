# Mission: Bundle 1 — deps pin, Vercel npm ci, Next 16.5.1, audit fix — 2026-12-15

## What shipped (uncommitted at time of writing)

| Step | Change | Evidence |
|---|---|---|
| A | 11 `latest` pins → exact lockfile versions (behavior-preserving) | `package.json:27,32,35,37-38,45-47,52-54`; lockfile root specs synced only (hand-sync after `package-lock-only` regen pruned 35 entries → reverted); `npm ci` exit 0 twice, resolved-version diff 0/978 |
| B | `vercel.json` installCommand `npm install` → `npm ci --legacy-peer-deps` (matches CI) | `vercel.json:4` (1 line) |
| C | `next` + `eslint-config-next` → 16.5.1 exact lockstep; removed `images.remotePatterns` (−9 lines) | Pins `package.json:32,49`; shipped 16.5 docs read (Node ≥20.9, Turbopack default, middleware→proxy rename-only, removals table) — grep for removed APIs = 0 hits; <Image> grep = only TmdbImage + profile, both unoptimized, no caller overrides |
| D | `npm audit fix` (no --force): 34 → 15 vulns (17m/15h/2c → 7m/8h/0c) | Criticals cleared (next via bump, cross-spawn 7.0.6→7.1.2). Remaining = deferred chains only: prisma chain ×5 high + next-pwa chain ×3 high + ×7 moderate, all build/CLI-time. Movements within caret ranges (zod 4.4.3→4.6.7 spec `^4.4.3` unchanged, vite/js-yaml/fast-uri/brace-expansion/source-map-js/terser/@typescript-eslint/vitest patches, sharp→0.35.6 via next) |
| Gate | Final tree: npm ci, prisma generate, lint, typecheck, test 67/67, build (Next 16.5.1 Turbopack, 60/60 pages) | All exit 0; only warning = pre-existing middleware→proxy deprecation |

Reviewer verdict: **PASS, no must-fix before commit.** One claim corrected: audit fix DID move two parent-driven nested majors (dev/build-only, LOW, accepted): `minimatch` 10.2.6→11.0.13 nested under typescript-estree, `ajv-formats`→3.0.1 nested under schema-utils (top-level unchanged). No rollback recommended.

## Finding: PWA service worker absent in production (pre-existing, own mission)

`next-pwa` generates the SW only in its `webpack()` hook; Next 16 `next build` defaults to Turbopack, so the hook never runs — no `sw.js` in `public/` or `.next/` on either 16.3.1 or 16.5.1 (A/B-proven by engineer, mechanism confirmed by reviewer in next-pwa/next-intl source). Prod ships manifest+icons but no SW/registration since at least Next 16. Decision owed (separate mission): `next build --webpack` (needs own gate on refreshed webpack tree), replace next-pwa with Turbopack-compatible option, or drop PWA claim. Does not block Bundle 1.

## Not checked / risks

- Audit counts (34→15) engineer-run; composition statically verified by reviewer, counts not re-run read-only.
- Vercel Node version unpinned in repo (no `engines`, no vercel runtime pin) — next 16.5 requires ≥20.9; pre-existing floor, pin separately.
- `TmdbImage` spread-order fragility (pre-existing LOW): `unoptimized` before `{...props}` — future caller passing `unoptimized={false}` would fail closed now that remotePatterns is gone. One-line hardening follow-up.
- Prisma 7.10.1 chain + next-pwa chain remain (15 vulns, build/CLI-time) — deferred dedicated bundles per rescan.
- Runtime behavior of Next 16.5 on prod (auth wrapper, PWA config load) — build-proven only; post-deploy smoke owed with bundles' other live checks.

## Files

`package.json`, `package-lock.json`, `vercel.json`, `next.config.mjs` (remotePatterns only)

## Next

Commit → push (Vercel `npm ci` path exercised for real) → Bundle 2 library data-trust. SW/PWA strategy = own mission decision.
