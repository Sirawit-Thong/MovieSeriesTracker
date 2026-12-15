# Mission: Final rescan fixes (E1–E8) + G1–G4 test gaps — 2026-12-15

## Findings fixed (reviewer final rescan)

| # | Fix | Evidence |
|---|---|---|
| E1 | Banned redirect loop: proxy exempts last-segment `login` from banned page redirect; login page reads `?error=` (banned → Login.errorBanned, others → Login.errorGeneric, mirrored keys), banned+authenticated shows Sign out | `proxy.ts` exemption; `login/page.tsx` banner + Suspense |
| E2 | Annotation fetch-overwrite race: provider seqRef bumped on every setAnnotationData; initial GET applies only if seq unchanged (success + error paths); SeasonList toggles gated on ctx.isLoading | `AnnotationProvider.tsx` seq guard; `SeasonList.tsx` |
| E3 | Search badge cross-page miss: logged-in search batch-resolves DB rows for TMDB-only tmdbIds (movie/tvSeries findMany in-list), folds into annotation lookup, mirrors status onto tmdbId-keyed entries; people/logged-out unaffected | `api/search/route.ts`; new test (red: findMany uncalled → green) |
| E4 | Search TMDB chip moved below rating pill (top-9) on movie+TV cards | `SearchResults.tsx` |
| E5 | Determinism: `{tmdbId:'asc'}` tiebreaks (people popular/list, local search ×3) + `nulls:'last'` on nullable popularity/voteAverage DESC orderBys (homepage/listing/tier queries); tier/list test expectations updated red→green | `media-queries.ts`, `search.ts`, tests |
| E6 | Filmography badge `'Movie'` hardcode → localized Library.movies/tvSeries via tLib | `Filmography.tsx` |
| E7 | DEPLOY.md corrected (serwist build installs, Turbopack build, proxy.ts, no stale middleware/rewrites claims) | `DEPLOY.md` |
| E8 | Dead exports deleted: `toMediaItem` (media-queries, zero importers), `isLockConflict` + its 6 test cases (pre-single-global semantics) | grep zero refs in src |

Also in this closing set (QA G1–G4, committed separately as 17b6dee): episode-toggle P2021→500 pin, TMDB-down local-only search pin, count>total WATCHED pin, cross-source dedupe pin — each mutation-red proven.

Gate: lint/typecheck/test 179/build exit 0 (CEO re-ran full suite: 179 passed). Reviewer: PASS on Wave5 (items resolved), E1–E8 verified by CEO diff inspection (proxy exemption + provider seq guard read directly).

## Remaining (owner/manual only — no executable code backlog)

- Prod schema: `npx prisma migrate deploy` (additive: EpisodeWatch + AdminAuditLog) — until then features dormant-safe (episode GET [], toggle honest 500→UI revert, audit writes swallowed+logged, audit page empty).
- One signed-in browser pass (consolidated list in STATE.md): SW activation/offline, banned-loop check, picker/share/date flows, admin Wave2 UI, episode toggles (incl soft tv→tv navigation + context freshness), library URL/back behavior, stats strip, genre sheet, search tabs/paging/badges, listing combos, detail caps visuals, retina/optimizer avatar, TH copy read-through, SR pass.
- DB spot-check (optional): NULL populations for voteCount/voteAverage/popularity to decide tiebreak/nulls follow-ups on remaining sorts.
- Deferred documented: SearchBar dedupe (6-axis rationale in ghost-session record), Serwist configurator speed migration (webpack works), tmdb/client catch-retry (proof-doubt), Popular tier DB counts.

## Files

E-fixes: proxy.ts, login page, AnnotationProvider, SeasonList, search route+test, SearchResults, media-queries(+test), search.ts, Filmography, DEPLOY.md, sync-lock(+test deletions), messages (+2 keys/locale Login.errorBanned/errorGeneric).
