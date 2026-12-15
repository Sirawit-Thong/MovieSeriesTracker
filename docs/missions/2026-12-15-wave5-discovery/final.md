# Mission: Wave 5 — discovery, a11y, root locale pages — 2026-12-15

## What shipped

| Area | Change | Evidence |
|---|---|---|
| Listings | `sort` (popularity/rating/year/title, invalid→popularity), exact `year`, `minRating` on movies+tv-series via shared sanitizers; popularity ordering now ends `{tmdbId:'asc'}` everywhere (listings too); MediaFilterBar labelled selects with param preservation (page reset on change, preserved on pagination) | `media-queries.ts` sanitizers+orderBys; tests incl. sort-mapping its |
| Search | Honest error state ≠ empty + Retry (page-1 refetch); type tabs (aria-pressed, counts, `?type=` URL sync); API `page` clamp 1–5 → TMDB passthrough + local offset, `hasMore` capped server-side at page<5 (reviewer fix: no infinite no-op Load More), client append dedupe per group + seq guard (loading flag reset on new query — reviewer fix); logged-in `libraryStatus` badges from one batched annotation lookup (DB-local movie/TV only) | `api/search/route.ts`, `SearchContent.tsx`, `SearchResults.tsx`; page-clamp test red→green |
| A11y | aria-label/pressed/expanded/haspopup on library stars/remove/dismiss/clear, selects, Filmography bookmark, scroll arrows, watchlist remove, Header mobile close + user-menu, SeasonList expand, UserNotes toggle, AddToLibrary dropdown | Grep-verified sites; Filmography choice below |
| Filmography membership | True toggle: membership map built once from exhaustive paginated `/api/library` (tmdbId→annotationId, annotation-sourced items), buttons disabled/spinner until settled, labels Add/In-library, DELETE annotation on toggle-off (whole annotation incl rating/notes — matches Library remove); fetch failure fails open to pre-fix behavior | `Filmography.tsx`; no DOM harness — manual pending |
| Root pages | Shared client `RootFallback` (notFound/error/offline) reading NEXT_LOCALE cookie via useSyncExternalStore (EN server snapshot, decode-guarded), sets document lang; global-error html/body+reset preserved | `RootFallback.tsx`, root pages delegate |
| Riders | Popular/trending/top-rated orderBy +`{tmdbId:'asc'}` (deterministic hourly cache); CSV formula-prefix neutralization both exporters (+login-logs test); DEPLOY.md Google-gate wording corrected | `media-queries.ts`, escapers, tests |

Gate: lint/typecheck/test **180**/build exit 0 (CEO re-ran full suite 180 passed). Reviewer round 1: ISSUES (hasMore clamp loop, stuck isLoadingMore, Filmography aria-pressed misreport) → all fixed + 2 minors (cookie decode guard, out-of-range select values as extra options); CEO verified suite.

## Not checked / owed manual

Search tabs/paging/badges visuals, load-more retry after failure, root cookie swap flash (EN→TH), screen-reader pass, listing sort/filter URL combos, Filmography toggle flow incl. membership spinner + toggle-off deletion semantics, genre-chip collection preservation (fixed in Wave1 follow-up).

## Files

26 tracked modified + 3 new (search route test, login-logs test, RootFallback). Commits: feat(discovery) code + docs.

## Next

Final rescan (reviewer+qa) after Wave 5 lands, then consolidated manual-checks list to owner.
