# Mission: Perf B1 — homepage fast path — 2026-12-15

## What shipped

| # | Change | Evidence |
|---|---|---|
| 1 | Trending fetched once, reused for Popular (was 6 section queries → 4; Popular sections keep own headings, identical ranked content as alias query before) | `page.tsx:60-66,117-118`; alias equivalence `media-queries.ts:27-33≡40-46`, `68-83≡89-104`; getPopular* exports retained, homepage sole caller |
| 2 | `priority` images only in first homepage section (was ~40 eager across 6 sections × mobile/desktop branches → 6) | `MediaSection.tsx:21-22` prop default false, gates `:133,:179,:208`; `page.tsx:176-183` first section only; other callers default-safe (homepage is sole MediaSection caller) |
| 3 | Cache: ISR trial FAILED (prerender P1001, no DB in CI build) → landed `force-dynamic` + `unstable_cache(revalidate=3600)` around whole homepage data unit, keyParts `[homepage-data, locale, SECTION_LIMIT]` | `page.tsx:58-110`; reviewer confirmed inline pattern is the shipped-16.5-docs prescribed pattern (cache key = args+fn+keyParts, closures in keyParts); payload plain-serializable both miss/hit (movie dates ISO-normalized, TV firstAirDate is String column); no revalidateTag wiring exists anywhere to miss |
| 4 | Resolver: dedupe by type:tmdbId, DB-id+title fast path skips tmdb re-lookup, opt-in locale-filtered lean translation select `{entityId,iso6391,data}` (homepage opts in; other callers unchanged semantics) | `resolve-localized-titles.ts:25-29,32-40,50,61,89-92`; fallback locale→en intact |
| 5 | Scroll-handler flip-guard (refs mirror state, setState only on flip) | `MediaSection.tsx:37-55` |
| 6 | Rating badge `backdrop-blur-sm` removed (country badge untouched) | `MediaCard.tsx:69` |
| 7 | MEDIA_SELECT trimmed backdropPath/overview (8→6 fields, optional on MediaItem type) | `media-queries.ts:10-17,248,250`; consumers verified render neither |

Gate: lint/typecheck/test 77/build exit 0 (CI-mirror build; homepage remains ƒ dynamic by design in fallback path). Reviewer: **PASS, no must-fix.**

## Honest scope of the win

B1 saves DB work and eager-image contention — it does NOT reduce rendered img tags: Popular still renders the same cards as Trending (by design — two sections, same ranking), and mobile+desktop duplicate branches remain until B2. Homepage queries on cache miss 10→6 (rounds 3→2); within 1h of first hit, 0. Eager priority imgs ~40→6.

## Not checked / owed after deploy

- Cache-hit reality on Vercel: 2nd homepage load fast / no DB queries (TTFB drop); year rendering on Trending Movies+TV in en+th on a cache HIT (miss/hit type consistency is code-proven, runtime confirm owed).
- ≤1h staleness: sync/admin changes appear on homepage within an hour; no tag invalidation exists (accepted tradeoff).

## Files

`src/app/[locale]/page.tsx`, `src/lib/db/media-queries.ts`, `src/lib/db/resolve-localized-titles.ts`, `src/components/media/MediaSection.tsx`, `src/components/media/MediaCard.tsx`

## Next

B2 MediaSection unify (single responsive DOM) → B3 images (optimizer DNS smoke test first) → B4 library trim. Backlog in STATE.md.
