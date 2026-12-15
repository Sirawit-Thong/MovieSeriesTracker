# State

- Updated: 2026-12-15
- Standing authorization (user): commit + push automatically after every completed+reviewed bundle; report hashes + CI result. Plus: continue autonomously through all remaining executable backlog after each job.
- Active phase: Ghost-session termination DONE (jwt return-null patch, gate green, CEO diff-verified) — committing/pushing now. SearchBar dedupe assessed + DEFERRED with documented rationale (6-axis contortion vs ~35 lines saved, header blast radius, no component harness). All executable backlog from scans is now complete except owner-gated/manual items below.
- Production: LIVE https://movie-series-tracker.vercel.app/ (single-user intent, public sign-up). Ghost fix goes live on push.
- Working on: nothing in flight after push.
- Last gate: lint/typecheck/test 129/build (webpack) exit 0 on ghost tree. format:check red 140 (not in CI, untouched).
- Blockers: none for code. Remaining items need OWNER (below) — no further autonomous code work queued except optional items listed.

## Owed — owner manual pass (one signed-in session, TH+EN)

1. Ghost session: create throwaway user → sign in → admin deletes user → reload shows signed-out, cookie gone. Normal + banned regressions.
2. SW: DevTools → Application shows SW activated; airplane mode → navigation serves /offline; repeat visit uses cache.
3. Optimizer avatar: logged-in Google avatar renders in Header/profile via /_next/image.
4. Redesign M1–M12 spot checks (error≠empty, sheet open/close/Esc/focus, pills, debounce dim, load-more >50 items, TMDB placement/banner clear, TH title sort with real Thai titles, country persistence).
5. B1 cache-hit: second homepage load fast, years render en+th. B2 visual matrix (390px grid / ≥1280px scroll+buttons). B3 retina poster sharpness. B5 detail caps visuals (popular titles >120 images/>200 crew counts sane).
6. Security curls: spoofed XFF vs rate limit, banned session 403 + auth endpoints reachable, banned Google first sign-in.
7. DB spot-check for Popular tiebreak (optional): count NULL voteCount/voteAverage/popularity rows on Movie/TvSeries to decide tiebreaker/nulls-last follow-up. Query sketch: SELECT count(*) FILTER (WHERE "voteCount" IS NULL), count(*) FILTER (WHERE popularity IS NULL) FROM "Movie"; (same TvSeries).
8. TH copy native spot-check (profile/login/register new keys).

## Optional future (owner decision, not queued work)

- Serwist configurator migration (Turbopack builds ~21s vs webpack ~57s): needs layout SerwistProvider + serwist.config.js + @serwist/cli/esbuild/concurrently deps + vercel buildCommand `next build && serwist build`; SW generation already proven under Turbopack in that mode. Do only if build time annoys.
- SearchBar primitive extraction (Sketch B) as own mission with visual QA budget.
- PWA offline depth beyond current fallback (navigation caching is deliberately NetworkOnly for auth safety).

## Evidence

Mission records docs/missions/2026-12-15-{verify-plan,annotations-wipe,security-validation,deps-bundle1,library-redesign,perf-b1-homepage,correctness-bundle,perf-b2,perf-b4,correctness-i18n,test-bundle,comment-sweep,perf-b3-riders,mega-batch,serwist-sw,perf-b3-full,ghost-session}/. CI green through B3-full docs (49527216891 was prior run; latest runs tracked in git log).
