# Mission: /library filter redesign (Direction A) + honesty fixes — 2026-12-15

## What shipped

Spec: `spec.md` (same directory). Implementation per spec §5 file plan:

- **API** (`src/app/api/library/route.ts`): object contract `{items,total,limit,offset}` (limit clamp 1..500 default 100 kept; offset floor/clamp ≥0); total computed post-filter pre-slice; title sort by displayed title (`localizedTitle ?? original`) via `Intl.Collator(locale, numeric, base)` on merged list, DB entityId orderBy removed for title path; total-order tiebreaker entityType↑entityId↑ in all modes; NaN rating comparator fixed.
- **UI**: new `LibraryFilterBar.tsx` (desktop two-row sticky toolbar top-14/md:top-16 z-40; mobile sticky search+Filters+view row + live-apply bottom sheet, document-level keydown trap while open, Esc/backdrop, focus trap+return, scroll-lock); unified pills for search/type/status/country + clear-all (sort/view untouched); quick-chips deleted in Library; own-library first, TMDB-add compacted below grid with stale-banner clear on typing; 300ms debounce, skeleton first-load only, dim+aria-busy on refilter; Load-more with append dedupe by entityType:entityId, "Showing X of Y", blocked while refiltering or while libraryError (recovery via banner Retry/filter change); honest states: error+Retry (no items) / error banner (with items) / filtered-empty + Clear CTA / true-empty distinct.
- **CountryFilter**: optional `variant:'inline'` + `showCounts` (defaults unchanged — MediaFilterBar pixel-identical); 44px targets gated to Library usage; localized Country label.
- **i18n**: exactly 18 new Library keys mirrored en+th (§7.5), verified programmatically.

## Criteria vs evidence

| Criterion (spec §13) | Evidence | Verdict |
|---|---|---|
| 1 API object/total/offset paging | route.test.ts §9.1 rows (pages disjoint, echoes, clamps −5/abc/1.9, search-respects-total) | PASS |
| 2 Title sort EN+TH/numeric/tiebreak | Collator sort merged pre-slice; EN/numeric/tie tests behavioral; TH test uses Latin-script TH fixture (localized-wins proven; Thai-script collation = M11 manual) | PASS (code; M11 pending) |
| 3 Error ≠ empty ≠ filtered-empty | §7.3 precedence in LibraryContent render | PASS (code; M1/M2 pending) |
| 4 Sticky toolbar + sheet | Sticky offsets/z verified; sheet live-apply, Esc/backdrop/Done, scroll-lock, focus trap+return (document-level after round-2 fix) | PASS (code; M3–M5 pending) |
| 5 Unified pills/clear-all, chips gone | Pills all facets + per-pill remove; grep clean | PASS (code; M6 pending) |
| 6 Debounce/dim/skeleton | 300ms debounce + cleanup; dim+aria-busy; skeleton first-load only | PASS (code; M7 pending) |
| 7 Showing X of Y / Load-more | Append+dedupe+offset-only-on-success; round-1 race fix (guard+disabled while refiltering) and round-2 fix (blocked while libraryError; both error clears) | PASS (code; M8 pending) |
| 8 Countries once / persistence | Deps [session]; localStorage untouched | PASS (code; M9/M12 pending) |
| 9 TMDB below grid + banner clears | Block moved (handlers semantically identical), clears on keystroke/empty/clear-button | PASS (code; M10 pending) |
| 10 Gate | lint/typecheck/test 77/77/build exit 0 (engineer, re-run after round-2 fixes) | PASS (attested) |

Review loop: round 1 ISSUES (load-more race, stale loadMoreError, Shift+Tab escape) → fixed; round 2 ISSUES (focus-to-body via clear-all unmount; append after failed page-0) → fixed (document-level trap; libraryError gate on all append entry points); round 3 **PASS, commit-ready**. Resize-≥md-while-open graded follow-up (Esc recovers; auto-close recommended).

## Not checked / owed after deploy

Manual rows M1–M12 (spec §9.2) on a signed-in dev/prod account, TH+EN, desktop+mobile — notably extended M5 (activate inline CountryFilter clear-all → Tab pulls into panel, Esc closes, focus returns) and M8 extended (failure-inject filter change on >100-item account → append buttons disabled until banner-Retry success), M11 real Thai-script title sort. No DOM harness exists in repo (skill §2) — manual is the honest rung.

## Files

Modified: `src/app/api/library/route.ts`, `route.test.ts`, `src/components/library/LibraryContent.tsx`, `src/components/media/CountryFilter.tsx`, `src/messages/en.json`, `src/messages/th.json`
New: `src/components/library/LibraryFilterBar.tsx`

## Follow-ups (non-blocking)

Auto-close sheet on ≥md crossing; Thai-script collation fixture; contextual facet counts (phase 2); URL-state persistence spec; MediaFilterBar label localization (its CountryFilter trigger still defaults English — untouched per spec).

## Next

Backlog in STATE.md: test bundle (translation-sync first, save 502/500, i18n parity, password), auth() sweep, AnnotationPanel decision, P2 cleanup, SW/PWA strategy decision, prisma/next-pwa deferred chains.
