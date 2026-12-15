# Mission: Wave 3 — library depth (filters, URL state, stats) — 2026-12-15

## What shipped

| # | Change | Evidence |
|---|---|---|
| 1 | API filters: `genre` (repeated, OR-within-facet via media junction ids), `year` exact, `minPersonalRating` 1–5, `minTmdbRating` 0–10 — JS-applied AND across facets before total/sort/slice; invalid → 400 before Prisma | `route.ts` validation + filter block; tests incl. country×genre regression (see fix below) |
| 2 | Sorts: `releaseDate` desc nulls-last, `addedAt` desc (createdAt on annotated + synthetic rows); tiebreaker entityType↑entityId↑ all modes | `route.ts` sort block; disjoint-paging tests for both new modes |
| 3 | `GET /api/library/stats`: annotations-only aggregates {total, byStatus, byType, meanPersonalRating, episodesWatched (TV sum), genres[{id,name,count}] count-desc/name-asc, years distinct desc}; auth wrap 500/401 like library route | `stats/route.ts`; 4 tests |
| 4 | UI: GenreFilter multi-select (CountryFilter-modeled, aria-pressed), year + rating selects, pills for all facets, clear-all resets all; URL-persisted state (mount-init from searchParams, canonical replace sync, debounced search syncs URL, country localStorage read-once migration then URL-only); stats strip (total/watched/mean/episodes + top-3 genre chips setting filter) silent-hide on failure | `LibraryContent.tsx`, `LibraryFilterBar.tsx`, `GenreFilter.tsx` |
| 5 | i18n +11 keys/locale mirrored (sortReleaseDate/sortAdded/genre/noGenres/year/allYears/allRatings/minTmdbRating/statsTotal/statsMeanRating/statsTopGenres) | parity 533=533 pre-existing +11 = 544 (tests green) |

## Review fix (must-fix caught in review)

Country filter block restarted from `allResults`, discarding genre/year/rating facets when combined with country. Fixed to chain `filtered.filter` + regression test (country×genre AND semantics, total=1) red→green + genres-select assertions. CEO verified fix line + re-ran route tests (34 passed).

Gate: lint/typecheck/test 146/build exit 0. Reviewer: PASS after fix (other items verified; minor gaps noted: genres-select assert added in fix, empty-library stats test, stats-strip zero-state — deferrable).

## Not checked / owed

Manual: URL share/back behavior (back/forward does not re-init state v1), stats strip visuals, genre panel in mobile sheet, shared-URL genre absent from stats (numeric pill fallback), genre chips on stats strip stale until remount after mutations, hydration: country localStorage initializer (client-only read, SSR [] — possible mismatch warning for returning users, verify in browser).

## Files

Route+tests, stats route+tests (new), LibraryContent, LibraryFilterBar, GenreFilter (new), messages.

## Next

Wave 4: episode tracking + admin audit log (schema-bearing; see STATE.md).
