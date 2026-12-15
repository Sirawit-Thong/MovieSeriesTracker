# Mission: Correctness bundle — annotation sync, auth sweep, resolver collision, sign-out, sheet auto-close — 2026-12-15

## What shipped

| # | Change | Evidence |
|---|---|---|
| 1 | Shared `AnnotationProvider` (single GET, gated on authenticated session) wraps movie/TV detail pages; `AnnotationPanel` + `AddToLibraryButton` consume it (standalone local-fetch fallback retained, dead in-tree); every successful mutation pushes server row into shared state; removal→null clears panel; children render-time sync from parent values (primitive-compare guards — typed notes survive sibling mutations) | `AnnotationProvider.tsx`, wraps `movie/[id]/page.tsx:210-212`, `tv/[id]/page.tsx:220-222`; greedy grep: only callers are detail pages, exactly one GET when wrapped |
| 2 | Honest saves: `res.ok` checked everywhere (rating reverts to captured pre-click value on failure; notes keeps text, hides "Saved", shows error); new `annotation.saveFailed` key en+th | `PersonalRating.tsx:44-64,110-114`, `UserNotes.tsx:64-79,170-174`, `en.json:146`/`th.json:146` |
| 3 | auth() sweep: try/catch→500 JSON at 13 API sites (annotations GET/POST + [id]×3, watchlists ×7, library/countries) + `requireAdmin` helper wrapped once via existing `{response}` contract (all 17 callers guard before use); already-wrapped sites untouched; RSC auth sites intentionally left | `lib/admin.ts:17-22`; annotations auth-reject tests +2 (`route.test.ts:93-118`, red-first: threw pre-fix) |
| 4 | Resolver collision fixed: output keyed `type:tmdbId`; ALL consumers updated (homepage, movies, tv-series, detail recs, MediaSection); tandem identical bug on person page (producer + Filmography + PersonDetail) keyed by `mediaType:mediaId` | `resolve-localized-titles.ts:30,137,143`; grep zero bare-key lookups remain; new `resolve-localized-titles.test.ts` 5 tests (collision red-first: tv overwrote bare key 100) |
| 5 | Profile sign-out button, same `signOut({callbackUrl:'/'})` mechanism as Header | `profile/page.tsx:394-404` vs `Header.tsx:182-194` |
| 6 | Sheet auto-close on ≥768px via matchMedia listener (cleanup intact, close reuses scroll-lock/focus-return path) | `LibraryFilterBar.tsx:109-118` |

Gate: lint/typecheck/test 84/84 (77+5 resolver+2 annotations)/build exit 0. Reviewer: **PASS, commit-ready, no must-fix.**

## Not checked / owed manual (browser, signed-in)

- Rating/notes save-failure visuals (block POST → error+revert, notes text retained); Add→status→remove sync without reload incl. rating-first creating row flipping button to badge (spec-intended consequence); profile sign-out redirect incl. `/th/profile`; sheet resize-crossing auto-close + scroll unlock; person filmography collision rendering.
- Provider `error` not cleared by later successful mutation (pre-existing edge, same as old components) — optional 1-line follow-up.
- Dead standalone fallback paths in panel/button retained-for-safety (parsimony follow-up, non-blocking).

## Files

26 modified + 2 new (`AnnotationProvider.tsx`, `resolve-localized-titles.test.ts`) — full list in commit.

## Next

Backlog (STATE.md): Perf B2 MediaSection unify (needs Popular-sections + mobile-layout decisions) → B3 images (optimizer DNS smoke first) → B4 library trim → test bundle (translation-sync first) → P2 cleanup (aria-pressed ×2, hardcoded strings, dead components incl. WatchStatusButton, `.prettierrc` key, Vercel Node pin, proxy rename) → PWA decision → prisma/next-pwa deferred chains.
