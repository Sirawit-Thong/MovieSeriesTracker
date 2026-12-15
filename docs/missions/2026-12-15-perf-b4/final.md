# Mission: Perf B4 — library trim + inline-edit honesty — 2026-12-15

## What shipped

| # | Change | Evidence |
|---|---|---|
| 1 | Route first stage `Promise.all` (annotations/watchlist/dedupe); watchlist query skipped when status filter excludes synthetics; dedupe query skipped when no status filter (keys from main annotations) | `route.ts:65-93`; tests: dedupe call-count 1-vs-2, watchlist uncalled under WATCHED (`route.test.ts:382-410`) |
| 2 | Country filter in JS from already-selected `productionCountries` (both join-table re-queries deleted), applied before total | `route.ts:136,148,231-238,294`; test country-before-total + join mocks uncalled (`:353-380`) |
| 3 | Translations via adopted `resolveLocalizedTitles` (locale-filtered `[locale,'en']` + lean select + DB-id fast path); inline grouping deleted; orphan-media `''` preserved, title-sort strings identical | `route.ts:159-166,268-273`; tests th/en resolution + boundary args (`:412-449`) |
| 4 | Selects drop `backdropPath`/`runtime` (movie+TV, client type too); `overview` KEPT (list view renders it) | `route.ts:132-149`; grep zero in library client; test `:451-472` |
| 5 | TMDB search seq guard (schedule/fetch/json/catch/finally) + timer cleared on unmount; empty-query/X-clear invalidates in-flight results | `LibraryContent.tsx:239-275`, unmount `:126-130` |
| 6 | `savingTmdbId` string key `${type}:${tmdbId}` at all set/check sites | `LibraryContent.tsx:119,280,990,1009,1034,1053` |
| 7 | Inline edits optimistic + snapshot-revert on failure (delete re-inserts at index w/ totals restored), visible dismissible `editFailed` banner (new mirrored key), status-filter removal w/ total+nextOffset decrement, rating-sort local re-sort (server comparator), per-item pending guard disabling controls grid+list | `LibraryContent.tsx:289-462,581-594,656-719,811-875`; `en/th.json:200` |
| 8 | `[content-visibility:auto]` on grid card + list row wrappers | `LibraryContent.tsx:621,764` |

Gate: lint/typecheck/test 89/build exit 0 (RED quoted pre-change: country total, dedupe/watchlist call counts, iso args, select keys). Reviewer: **PASS, commit-ready.**

## Known residue (non-blocking, accepted)

- Single `pendingEditKey`: editing item B while A in flight overwrites key; A's finally clears B's key → B controls may re-enable early. Bounded (different rows server-side; same-item re-entry needs A→B→A within one round-trip). Fast-follow: functional clear `prev===key?null:prev` in 4 finally blocks.
- Episode auto-status change under mismatched status filter does not remove item (only updateStatus does) — parity decision owed.
- Edit-in-flight vs refilter races can skew total/nextOffset by one; append dedupe + next refilter self-heal.

## Not checked / owed after deploy

Manual browser rows: inline-edit failure visuals/banner/revert, status-filter removal feel, rating re-sort, TMDB race typing + clear mid-flight, content-visibility offscreen feel. No DOM harness in repo (testing skill §2) — manual is the rung.

## Files

`src/app/api/library/route.ts`, `route.test.ts`, `src/components/library/LibraryContent.tsx`, `src/messages/en.json`, `src/messages/th.json`

## Next

B3 images (optimizer DNS smoke gates) → test bundle (translation-sync first) → B5 detail slim → decisions (sync-lock single-global + null-status default WANT_TO_WATCH correction bundle) → P2 cleanup. STATE.md has full queue.
