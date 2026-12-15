# Mission: Perf B3 riders + tier/placeholder tests — 2026-12-15

## What shipped

| # | Change | Evidence |
|---|---|---|
| R1 | `TmdbImage`: `unoptimized` moved AFTER `{...props}` — pinned on, caller cannot re-enable the unconfigured optimizer. No caller passed `unoptimized` (grep). Wrapper defaults unchanged (alt only; no loading/decoding added) | `TmdbImage.tsx:9-14` |
| R2 | MediaCard poster w500→w342 | `MediaCard.tsx:33` |
| R3 | SearchResults movie/TV/person thumbs w500→w342 (3 sites) | `SearchResults.tsx:201,275,345` |
| R4 | Library `getPoster(item, size='w300')`: grid default w300, list-view (80px thumbs) w185; TMDB-search thumbs stay w300 (deliberate, apt for that grid) | `LibraryContent.tsx:479,608,734` |
| R5 | Movie/TV detail: poster w500→w342 + `loading="lazy"` with fetchPriority removed (backdrop w1280 remains sole eager/high hero); gallery `original` untouched | `MovieDetail.tsx:199,202,234-235,253`; `TvDetail.tsx:219,222,246-247,265` |
| T1 | NEW `src/lib/db/media-queries.test.ts` (5 its): tier fills/escalation/T3 floorless/empty-excludes/TV smoke — floors, notIn accumulation, take remainder, stop-at-limit, orderBy all asserted at db boundary (carve-out commented) | Mutation reds quoted (accumulation drop, take math) |
| T2 | `messages.test.ts` +1 it placeholder parity (ICU-aware name extraction + rich tags, per-key set compare) | Mutation {count→cnt} red naming Search.resultsFor; th.json restored md5-identical (CEO: messages diff empty) |

Gate: lint/typecheck/test 120/build exit 0. Reviewer: **PASS, commit-ready.**

## Remaining w500 classification (deliberate/out-of-scope)

MediaGallery thumbs w500 (4-col, defensible), PersonDetail hero w500 (out of scope), TMDB-search library thumbs w300, EpisodeList/TvDetail stills w300, cast w185 — all pre-existing deliberate sizes.

## Not checked / owed

Manual retina visual pass post-deploy (w342 at ~200px detail poster / ~240px desktop cards ≈1.4–1.7× effective — possible slight hi-DPI softness, accepted in brief). Optimizer path still gated on Vercel sin1 → image.tmdb.org DNS smoke test (unverified).

## Files

`TmdbImage.tsx`, `MediaCard.tsx`, `SearchResults.tsx`, `LibraryContent.tsx`, `MovieDetail.tsx`, `TvDetail.tsx`, `messages.test.ts`, NEW `media-queries.test.ts`

## Next

B5 detail slim (with tier tests now protecting media-queries during select trims) → P2 cleanup → rate-limiter extraction → PWA/prisma decisions. STATE.md queue.
