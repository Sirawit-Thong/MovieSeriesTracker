# Mission: Mega-batch — B5 detail slim, rate-limiter extraction, proxy rename, P2 cleanup, Prisma 7.10, PWA drop — 2026-12-15

Owner-approved all-in-one pass (standing commit+push authorization applied). Phase-gated internally (lint/typecheck/test/build after each phase).

## Phases as shipped

| Phase | What | Evidence |
|---|---|---|
| P1 B5 detail slim | Lean translation selects (movie chips only id/name/englishName/iso6391 to client; `data` Text server-side only; TV translations not shipped); take caps images120/videos50/cast100/crew200 (person images60, combinedCredits500) with groupBy counts feeding gallery/headers; rec backdropPath dropped; TV homepage/listing select trims; resolver iso-filter + DB-id fast-path on listings/detail-recs; ensureMediaCredits try/catch + in-flight dedupe Map; person page allSettled guards (TMDB sync failure no longer 500s page) | Gate after P1: lint/typecheck/test 120/build 0 |
| P2 rate limiter | `createRateLimiter({now,limits,defaultLimit,sweepThreshold})` factory in `src/lib/rate-limit/rate-limiter.ts`, logic verbatim from middleware (keying via getClientIp, cleanup, headers); proxy/middleware singleton calls `apply` first. 9 new tests (frozen clock 429 headers, per-IP/path, vercel-pref, reset boundary, register pin, sweep) + 2 mutation reds quoted | Tests 120→129 |
| P3 proxy rename | `src/middleware.ts` → `src/proxy.ts`, export `proxy`, `runtime:'nodejs'` removed (shipped proxy.md: runtime throws in proxy), matcher unchanged; SKILL.md/api-access refs updated; build log `ƒ Proxy (Middleware)`, deprecation warning gone | Gate after P3 green |
| P4 cleanup | aria-pressed LanguageSwitcher + CountryFilter toggles (+trigger aria-expanded/Escape); deleted WatchlistButton + WatchStatusButton (0 importers); person-sync SQLite comment rewritten accurately (Postgres); prisma.config fallback → postgres localhost URL; CastList `:scope > *` selector fix; backdrop-blur removed from 19 small badges (kept Header/BottomNav/sheet/lightbox); VideoList/CastList scroll flip-guards; login-log `getClientIp` reuse (OAuth null path preserved); `engines.node>=20.9.0`; Annotation standalone fallbacks deleted (provider-wrapped callers only, verified); pendingEditKey → ReadonlySet guard (4 handlers). tmdb/client catch-retry DEFERRED with proof-doubt (429 interpolated into thrown messages makes branch possibly reachable — untouched) | Gate after P4 green |
| P5 prisma | `@prisma/client` + `prisma` exact 7.10.1, generate clean, generated diff = 2 version-stamp files, adapter-pg 7.9.1 unchanged; audit after P5: 13 (prisma chain partially cleared) | Gate after P5 green |
| P6 PWA | Serwist @serwist/next 9.6.0 attempted: Turbopack build silently generated NO sw.js (plugin is webpack-hook only; warning quoted). One-off `--webpack` smoke DID generate 44,255B sw.js with /offline+manifest precache. Per pre-agreed fallback: reverted Serwist wiring (net-zero), uninstalled next-pwa, `next.config.mjs` = withNextIntl direct. Manifest/icons/layout untouched → home-screen app unchanged. **Real SW still owed:** configurator mode (@serwist/next/config, Turbopack-supported per warning) or prod `--webpack` build switch — own follow-up bundle | Server smoke: /manifest.json 200, /offline 200, /sw.js 404 post-revert (expected) |

Final gate: lint/typecheck/test **129**/build exit 0. Audit: 34 → **3 high / 0 moderate** (remaining: @prisma/config, effect, prisma — upstream-fixed only in later Prisma; next-pwa chain gone with dep removal).
Reviewer: **PASS, no must-fix** (all six phases verified in final tree; Serwist hardstop handling correct).
CEO pre-commit check: `git diff HEAD --stat` scope = mega files only; next.config diff = withPwa removal only.

## Not checked / owed

- Post-deploy: proxy runtime smoke (banned 403, rate-limit 429, intl routing), detail-cap visuals (images>120 top-by-vote subset, crew>200 show-more), Prisma 7.10.1 adapter-pg runtime compat on first real queries, phone manifest/Add-to-Home-Screen sanity.
- Serwist follow-up (configurator vs webpack-build decision) — see P6.
- B3-full optimizer still gated on live Vercel DNS smoke test.

## Commits (split by area)

1. perf(detail) B5 · 2. refactor(rate-limit)+proxy rename · 3. chore(cleanup) P2 · 4. chore(deps) prisma 7.10 + next-pwa removal + engines · 5. docs (this record + STATE)
