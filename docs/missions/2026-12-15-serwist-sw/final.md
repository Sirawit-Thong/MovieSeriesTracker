# Mission: Real service worker via Serwist (webpack classic) — 2026-12-15

Owner decision superseding the mega-batch fallback: ship a real SW now, not just drop next-pwa. (Home-screen "app" works via manifest standalone today; SW adds offline + repeat-visit caching.)

## What shipped

- `@serwist/next@9.6.0` + `serwist@9.6.0` exact; `withSerwistInit({swSrc:'src/app/sw.ts', swDest:'public/sw.js', disable: dev, cacheOnNavigation:false, additionalPrecacheEntries:[offline+manifest+icons]})` wrapping withNextIntl; standalone output preserved.
- `src/app/sw.ts`: precache manifest + explicit runtime rules — `/api/*` NetworkOnly, RSC NetworkOnly, navigations NetworkOnly with precached `/offline` fallback (documents only, on strategy error), `/_next/static/` CacheFirst 1y/200, images CacheFirst 30d/200, fonts SWR 1y/20, catch-all NetworkOnly; skipWaiting/clientsClaim/navigationPreload; cleanupOutdatedCaches. `defaultCache` deliberately NOT used (it caches /api GETs + RSC/HTML — reviewer verified in shipped code).
- Build switched to webpack in BOTH entrypoints: `package.json` build script + `vercel.json` buildCommand (`next build --webpack`), required because @serwist/next classic mode generates SW only via webpack hook (Turbopack silently emits none — proven by one-off smoke generating 44,255B sw.js). Configurator mode (Turbopack-capable) proven to generate SW but needs SerwistProvider in layout + `serwist build` step + extra deps — deferred as build-speed optimization (~57s webpack vs ~21.5s Turbopack observed).
- Registration is plugin-injected (`register:true` default, verified in client bundle); dev builds disable SW (plugin returns config unchanged).
- `public/sw.js` generated (43,956B, 90 precache entries incl. /offline + manifest + icons in rebuilt file) is `.gitignore`d — never committed; CI/Vercel regenerate it. Revision trimmed/hardened (`(stdout ?? '').trim() || randomUUID()` for Docker/no-git builds).

## Evidence

- Gate: lint/typecheck/test 129/build exit 0 (webpack, 46-57s); smoke: /sw.js 200 JS, /manifest.json 200, /offline 200, / 307 locale.
- Reviewer PASS: wiring matches shipped 9.6.0 docs/dist; no rule can store authenticated API/RSC/HTML (first-match trace + generated SW inspection); precache completeness vs public/ verified; scope clean.
- Audit: prod 0 vulns before+after; remaining 3 high = prisma chain upstream (unchanged by this bundle).

## Not checked / owed after deploy

Browser registration + offline behavior in DevTools (activate SW, airplane-mode navigation serves /offline, repeat-visit cache hits for images/static) — pending-deploy manual. Docker standalone build path with git-less revision fallback is statically hardened, unproven live.

## Files

`next.config.mjs`, `package.json`, `package-lock.json`, `vercel.json`, `src/app/sw.ts` (new), `.gitignore` (+`public/sw.js`), `DEPLOY.md` (--webpack notes). `public/sw.js` generated — ignored, not committed.

## Next

B3-full optimizer enable + live verify loop (separate bundle, CEO curls prod /_next/image after push; revert if broken). Then remaining STATE backlog.
