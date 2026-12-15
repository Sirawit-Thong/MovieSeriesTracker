# Mission: Serwist configurator migration (Turbopack SW) — 2026-12-15

## Problem found in review of first configurator attempt

Generated precache manifest contained 4 duplicate URLs (`/offline`, `/manifest.json`, both icons) with conflicting revisions (content-hash from public glob + git-HEAD from additionalPrecacheEntries) → serwist runtime throws `add-to-cache-list-conflicting-entries` at SW evaluation: SW would never install. HTTP-200 smoke cannot detect this. Configurator also precached prerendered auth/search HTML shells, bypassing sw.ts navigation NetworkOnly intent (data-free shells, low severity, but stale/offline-skeleton issues).

## Fix shipped

- `serwist.config.js`: `precachePrerendered: false` + `additionalPrecacheEntries` reduced to ONLY `/offline` (git-HEAD revision, trimmed; `crypto.randomUUID()` fallback when git unavailable — Docker path). Manifest/icons now arrive solely via the always-on `public/**` glob with content-hash revisions. False "replaces glob" comment deleted.
- `package.json` engines `>=20.9.0` → `>=20.19.0` (@serwist/cli engines floor; ESM config detection on Node 20 needs ≥20.19 — CI floats latest 20.x).
- Build back to Turbopack: `next build && serwist build` in package.json + vercel.json (no --webpack anywhere). `SerwistProvider` in [locale]/layout.tsx (cacheOnNavigation=false, disable in dev). sw.ts runtime rules unchanged (api/RSC/navigation NetworkOnly, offline document fallback, images/static/fonts caching).
- public/sw.js regenerated: 39,297B, **44 precache entries, zero duplicate URLs** (parser-verified by engineer + CEO spot-check: the 2nd `/offline` occurrence is the fallbacks entry, not precache).

## Evidence

- Gate: lint/typecheck/test 129/build (Turbopack, 10.2s build incl. serwist step) exit 0; smoke /sw.js+/manifest.json+/offline 200, / 307.
- Reviewer (first pass): BLOCKED on duplicates (mechanism traced in shipped serwist code + generated artifact); fix follows its recommended single edit exactly.
- Configurator generation under Turbopack proven; classic webpack mode (previous bundle) remains git history if rollback needed.

## Not checked / owed

Browser SW activation + offline navigation on deployed site (DevTools) — pending-deploy manual. CI Node 20 ESM config load (engines bump mitigates; first CI run is the test).

## Files

`serwist.config.js` (new), `next.config.mjs`, `package.json`, `package-lock.json`, `vercel.json`, `src/app/[locale]/layout.tsx`. public/sw.js gitignored artifact.
