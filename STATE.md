# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result.
- Active phase: Perf B1 (homepage fast path) DONE + reviewer PASS — committing/pushing now. HEAD before: 3579c0b.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). B1 goes live on push.
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 77/build exit 0 locally (CI-mirror). format:check red 140 (not in CI, untouched).
- Blockers: none. Owed live checks (owner): B1 — 2nd homepage hit cache-fast + year rendering en/th on cache HIT; redesign M1–M12 (ext. M5/M8/M11); rating-survives-status; spoofed-header curl; banned curls; banned OAuth first sign-in.

## Perf roadmap status

- B1 DONE: trending fetched once (Popular reuses), priority only first section (~40→6 eager), homepage data unstable_cache 3600 (ISR impossible: CI/Vercel build has no DB for prerender — P1001 proven; ≤1h staleness accepted, no tag invalidator exists), resolver DB-id fast path + dedupe + opt-in locale-filtered lean select, scroll flip-guard, badge backdrop-blur removed, MEDIA_SELECT trimmed. Record: docs/missions/2026-12-15-perf-b1-homepage/final.md. Note: img-tag count unchanged (Popular still renders same cards; mobile/desktop duplicate branches remain — B2).
- B2 NEXT (M): MediaSection single-DOM unify (kill mobile/desktop duplicate trees; measured 236 img/70 unique, 118 hidden) + visual QA both viewports.
- B3 (M): images — FIRST smoke-test Vercel sin1 → image.tmdb.org optimizer DNS (unverified); then either restore optimizer+remotePatterns or custom TMDB srcset loader (w185/w342/w500); right-size MediaCard w500→w342-class, library list thumb w300→w185; TmdbImage unoptimized-after-spread hardening.
- B4 (S/M): library trim — Promise.all 3 serial queries, skip dedupe query when no status filter, iso-filtered translation select, drop backdropPath/overview from library+TV selects, PAGE_SIZE 100→60, TMDB search abort/seq guard, content-visibility cards.
- B5 (M): detail slim — take caps images/videos/cast, strip translations from client props, revalidate (blocked by ensureMediaCredits write-during-render care).
- B6 PWA decision (own mission): --webpack spike vs Serwist vs drop next-pwa. SW absent since Turbopack default (proven pre-existing).
- Do-not-bother: indexes (covered), ETag library, virtualization, pg_trgm, webfont, admin splitting.

## Backlog beyond perf

Test bundle (translation-sync pure first, save 502/500, i18n parity, password, sync-lock rider) → auth() sweep (~14 API sites + lib/admin helper) → AnnotationPanel merge/retire decision → P2 cleanup (aria-pressed, mobile sign-out on profile, hardcoded strings incl. Library noImage key, dead WatchlistButton/.prettierrc key, Vercel Node pin ≥20.9, sheet auto-close ≥md, proxy rename, SearchBar defer) → prisma 7.10 + next-pwa chains dedicated bundles.

## Evidence

Mission records in docs/missions/: verify-plan, annotations-wipe, security-validation, deps-bundle1, library-redesign, perf-b1-homepage. CI green: 49453256182 (17b7fbd), 49454805185 (19c7bcf), 49457460170 (9f90dda), 49460100069 (3579c0b).
