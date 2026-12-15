# Mission: Perf B2 — MediaSection single-DOM + distinct Popular — 2026-12-15

Spec: `spec.md` (same directory). Owner decisions: Popular = genuinely different data; mobile keeps 2-column grid.

## What shipped

| # | Change | Evidence |
|---|---|---|
| 1 | `getPopularMovies/TvSeries` rewritten tiered: T1 voteAverage≥7 & voteCount≥500, T2 ≥6 & ≥100 (order voteCount desc, popularity desc), T3 floor-less popularity desc — every tier excludes Trending tmdbIds + already-fetched (`notIn`), take = remaining limit, never backfilled. Popular∩Trending=∅ by construction | `media-queries.ts:37-40,52-87,139-201`; notIn ×6 (3 tiers × 2 types) |
| 2 | Homepage cached unit phase-2 fetches Popular with Trending ids excluded, resolver input includes popular (dedupe downstream), Popular sections wired to popular data; keyParts/revalidate unchanged (stringified-fn key rolls cache on deploy) | `page.tsx:62-73,102-113,122-123,129-130,138-139` |
| 3 | MediaSection single DOM per variant: mobile grid-cols-2 everywhere; desktop md: horizontal-scroll (Trending/Popular) or grid 4/5/6 (TopRated) via spec-copied classes; scroll buttons hidden md:flex; HorizontalScroll logic verbatim (prettier whitespace hunks accepted, `-w` diff zero semantic hunks in logic region); localized key `type:tmdbId` preserved; priority unified `index<4` ×2 sites, first-section-only from page | `MediaSection.tsx:79,85,107,122,124-133,175-186`, items.map=2, viewport wrappers=0 |

Gate: lint/typecheck/test 84/build exit 0. Reviewer: **PASS, commit-ready, no must-fix.** Prettier deviation accepted (whitespace-only).
No test files added (no harness for server/cache/DOM paths per spec §7 — static greps V1–V3 independently re-confirmed by reviewer).

## Expected measurable effect (post-deploy verification owed)

Homepage `<img>` tags 236 → ~120 per locale (6 sections × 20, single DOM, Popular disjoint); DOM nodes ~2,929 → ~1,600 est. V5–V8 in spec §9.5 pending: live img count, Popular≠Trending visual, 390px/≥1280px × en/th matrix, cache miss→hit TTFB.

## Files

`src/lib/db/media-queries.ts`, `src/app/[locale]/page.tsx`, `src/components/media/MediaSection.tsx`

## Next

B3 images (optimizer DNS smoke test gates path) → B4 library trim → B5 detail slim → test bundle → PWA decision. Full backlog in STATE.md.
