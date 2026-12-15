# Spec: /library filter redesign (Direction A) + honesty fixes H1–H3

- **Job:** give the implementing engineer one coherent, decision-complete change to the
  `/library` filter section and `GET /api/library`, requiring no further design choices.
- **Reader:** the engineer implementing this slice in one pass.
- **Direction:** A — two-row sticky toolbar on desktop, bottom-sheet on mobile, live-apply.
- **Bundle:** the redesign **and** three honesty fixes (H1 error state, H2 title sort,
  H3 silent 100-cap) ship together because they share the same two files and state.
  Splitting them would mean touching `LibraryContent` fetch/render twice.

## 1. Goal

A signed-in user opening `/library` sees **their own library first**, filtered by a
labelled, height-consistent toolbar with unified removable filter pills and an honest
result count; on mobile the same filters live in a bottom sheet behind one sticky
"Filters" trigger. The page never again presents a failed fetch as "your library is
empty", never claims a title sort it does not perform, and never silently hides
items beyond the first 100.

## 2. Evidence baseline (verified in code, 2026-12-15)

| # | Fact | Owner |
|---|------|-------|
| E1 | TMDB-add search is a large block above the library filters: `py-4 text-lg` input, then a divider (`LibraryContent.tsx:348-496, 498-499`) | `LibraryContent.tsx` |
| E2 | Filter bar is one unwrapped row (`:501-598`): local search, type segmented, **unlabelled** status select (default option is bare `t('all')`), `CountryFilter` (no `label` passed → hardcoded English `Country` default, `CountryFilter.tsx:26`), quick-chips top-5 countries (`:545-564`, `text-[11px] py-0.5`), **unlabelled** sort select (the `sortBy` i18n key exists unused, `en.json:164`), view segmented | `LibraryContent.tsx`, `en.json:150-200` |
| E3 | Pills exist only for countries (`:600-632`), render for any active facet, and clear-all is a tiny text button with no per-facet removal for type/status/search | `LibraryContent.tsx` |
| E4 | No result count anywhere; country facets appear in 3 surfaces (dropdown panel, quick-chips, pills) | `LibraryContent.tsx`, `CountryFilter.tsx:138-142` |
| E5 | Fetch effect (`:115-143`) catches errors into silence (`:134-135`); `setIsLoading(false)` runs and the empty render (`:645-649`) shows `empty`/`emptyDescription` — a failed fetch is indistinguishable from an empty library (H1) | `LibraryContent.tsx` |
| E6 | Title sort orders by `entityId` twice: DB `orderBy: {entityId: 'asc'}` (`api/library/route.ts:65-66`) and merged comparator `a.entityId - b.entityId` (`:309-311`), while the UI promises Title (`sortTitle`, `en.json:167`) (H2) | `api/library/route.ts` |
| E7 | `limit` defaults to 100, clamped ≤500 (`route.ts:54`); client never sends `limit`; response is a bare array `sorted.slice(0, limit)` (`:315`) with no total — items past 100 are unreachable and unannounced (H3) | `api/library/route.ts`, `LibraryContent.tsx:122-128` |
| E8 | Countries refetch effect depends on `[session, items]` (`LibraryContent.tsx:90-97`) — every items change refetches `/api/library/countries` | `LibraryContent.tsx` |
| E9 | Local search fetches per keystroke (no debounce, `:143`); TMDB search already debounces 300 ms (`:159-177`) — mirror it | `LibraryContent.tsx` |
| E10 | Fixed header `h-14 md:h-16 z-50` (`Header.tsx:64-65`); layout compensates with `pt-14 md:pt-16` (`[locale]/layout.tsx:98`); `BottomNav` is `fixed bottom-0 z-50 md:hidden` (`BottomNav.tsx:64`) | layout |
| E11 | `GET /api/library` has exactly one consumer: `LibraryContent.tsx:130` (grep for `/api/library`; `/countries` and `/save` are distinct endpoints). `CountryFilter` has one other caller: `MediaFilterBar.tsx:67` (movies/TV pages) | repo-wide grep |
| E12 | Client `getTitle` prefers `localizedTitle`, then `movie.title`/`tvSeries.name`, else `'Unknown'` (`LibraryContent.tsx:306-311`); server already computes `localizedTitle` via `getLocalizedField(trans, locale, 'name', fallback)` (`route.ts:212, 218, 237, 243`) | both |
| E13 | i18n `Library` namespace exists in `en.json:150-200` / `th.json:150-200` (mirrored). Reusable keys: `all, movies, tvSeries, watched, watching, wantToWatch, dropped, searchPlaceholder, empty, emptyDescription, noResults, sortBy (unused), sortUpdated, sortRating, sortTitle, movie, tv, gridView, listView, clearFilters, remove, addToLibrary` | messages |
| E14 | Route tests use the boundary-mock harness in `api/library/route.test.ts` (mock `auth` + `prisma.*`, plain `Request`, no DB/network); vitest runs `environment: 'node'` — no DOM/component tests exist (see `.opencode/skills/testing/SKILL.md`) | tests |

## 3. The 12 decisions

### D1 — Section order: own library first, TMDB add demoted below the grid

Order top→bottom becomes: page header → own-library toolbar/pills → grid/list →
Load more → **TMDB add section** (compact) → footer.

- The TMDB section keeps its input + results rendering exactly as today, moved as one
  block below the grid, with `py-4 text-lg` shrunk to `py-3 text-base` (still ≥44 px
  tall) and a visible section heading using the existing `addToLibrary` key
  ("Add to My Library"). No collapsible/accordion (no new state).
- Rationale: the page's primary job is the user's own library; two adjacent search
  boxes (TMDB above, local below) were the top confusion source. Moving TMDB below
  the grid separates the two tasks by distance, not just by a divider. When the
  library is empty/no-results, the TMDB box sits directly under the empty-state copy,
  which is where "start adding" belongs.
- Stale banner rides along (§7.4): `handleTmdbSearch` clears `tmdbSaveError`
  immediately when a new non-empty query starts (today it persists while typing).

### D2 — API contract: `{items, total, limit, offset}` object, offset paging, page size 100

`GET /api/library` returns an object (breaking change, sole consumer E11):

```ts
{
  items: LibraryItem[],   // page slice; per-item shape UNCHANGED
  total: number,          // count AFTER all filters, BEFORE slicing
  limit: number,          // effective clamped limit echoed back
  offset: number,         // effective clamped offset echoed back
}
```

- New `offset` param: `Math.max(Math.floor(Number(searchParams.get('offset')) || 0), 0)`
  — NaN/negative/garbage → `0`, fractional floored (matches today's lenient `limit`
  parsing, `route.ts:54`). `offset > total` → `items: []`, `total` preserved.
- Client sends `limit=100` always (`PAGE_SIZE = 100` const in `LibraryContent`).
  First-paint payload is identical to today; paging only reveals the remainder.
- Client appends pages and dedupes by `${entityType}:${entityId}` (unique after the
  existing annotation/watchlist dedupe, `route.ts:89-105`). "Load more" button, not
  infinite scroll: explicit control, keyboard-reachable, no scroll-jacking (§9).
- Filter change resets to `offset=0` and **replaces** items. Load-more **appends**.
  See §6 for the full state sketch.

### D3 — Title sort: merged sort by displayed title via `Intl.Collator`, total-order tiebreaker

- Displayed title on the server mirrors client `getTitle` (E12):
  `localizedTitle` if non-empty after trim, else `movie.title` / `tvSeries.name`,
  else `''`.
- Locale: the existing `locale` query param (`route.ts:51`), restricted to
  `locale === 'th' ? 'th' : 'en'` (the only app locales; cannot throw RangeError).
  Collator: `new Intl.Collator(collatorLocale, {numeric: true, sensitivity: 'base'})`
  — `numeric` so "Title 2" < "Title 10"; `base` so case/diacritic differences don't
  split visually-equal titles (the tiebreaker then orders them deterministically).
- Sorting happens on the **merged, filtered** array before slicing (replacing
  `route.ts:305-315`). The DB `orderBy: {entityId: 'asc'}` title branch is deleted;
  `sortBy=title` falls through to the default `{updatedAt: 'desc'}` pre-merge order,
  which is irrelevant because the merged comparator fully decides final order.
- **Tiebreaker for every mode** (applied when the primary comparison is 0 or NaN):
  1. `entityType` ascending (`'MOVIE' < 'TV'` via `<`/`>`), then
  2. `entityId` ascending numeric.
  `(entityType, entityId)` is unique post-dedupe, so the order is total: page
  boundaries are stable across requests regardless of input order (required for
  offset paging to neither skip nor repeat rows, D2).
- Rating mode: treat `NaN` diff (both ratings null → `-Infinity - -Infinity`) as 0,
  then tiebreak — today that NaN comparator is a latent bug.
- Unknown `sortBy` values keep today's behaviour (treated as `updatedAt`); no new
  400 validation in this slice.

### D4 — Status control: labelled dropdown (desktop) / radios (sheet); quick-chips deleted

- Desktop: native `<select>` with a **visible** `<label>` (`htmlFor`), first option
  `statusAll` ("All statuses") — never bare "All". Five options do not fit a
  segmented control in TH (long labels: `อยากดู`, `กำลังดู`, …) alongside type +
  view segmented controls.
- Mobile sheet: radio group (native `<input type="radio">` + `<label>` rows,
  `min-h-11`). Type stays segmented (3 options) in both; sort becomes radios in the
  sheet, labelled select on desktop.
- **Quick-chips top-5 countries are deleted from `LibraryContent` only.**
  Rationale: one way to do the task — `CountryFilter`'s panel already lists every
  country (sorted by count) with search. Three surfaces for one facet is the bug.
  `MediaFilterBar`'s chips on movies/TV pages are out of scope (§11).

### D5 — Facet counts phase 1: result total only; country panel counts dropped in Library

- No per-option counts for type/status/country-vs-current-filters. Contextual counts
  would need a new aggregate API — explicitly deferred (§11).
- The only numbers shown: result total (`Showing X of Y`, D2), the sheet footer's
  result count, and the mobile trigger's **active-facet count badge** (a count of
  chosen filters, never presented as a result count).
- Country panel: `/api/library/countries` counts are **global** (all annotations +
  watchlists, `countries/route.ts:11-21`), so presenting them as per-option result
  counts under other active filters would be dishonest. Decision: **drop the numeric
  counts in Library only**, via a new optional `showCounts` prop on `CountryFilter`
  (default `true`; `LibraryContent` passes `false`). `MediaFilterBar` behaviour is
  unchanged (E11). Panel ordering (by global count) is retained internally — it is a
  sorting heuristic, not a displayed claim.

### D6 — Mobile sheet: live-apply container, no staged state, no preview fetch

The sheet is a container over the **same state setters** as desktop. There is no
draft copy, no Apply/Cancel, no preview request. The footer shows the last completed
response's total + a Done button that only closes.

- Rationale: one owner per piece of state (no draft-vs-live duplication to
  desynchronise); the API is a local DB query already debounced (D11); a staged
  "Show N results" fetch would double requests for libraries ≤500 rows. Users see
  results update live behind the sheet — the footer count follows the last response
  (dimmed while a refilter is pending, D11).
- Trigger: `md:hidden`, in the sticky mobile row. Text `filters` + badge with
  active-facet count when >0. `aria-haspopup="dialog"`, `aria-expanded={open}`,
  `aria-controls` → sheet id. `aria-label` uses `filtersActive` when count > 0.
- Sheet: `role="dialog" aria-modal="true" aria-label={t('filters')}`, `fixed inset-0
  z-[60]` (above header/BottomNav `z-50`, E10), backdrop click closes, **Esc**
  closes, Tab/Shift+Tab trapped inside, focus moves into the sheet on open and
  **returns to the trigger** on close, body scroll locked (`overflow: hidden`,
  restored on close/unmount). Panel: bottom-anchored, `max-h-[85dvh]`,
  `overflow-y-auto`, `rounded-t-2xl`. No drag/swipe (deliberately absent).
- Sheet sections, in order: Type (segmented, full width) → Status (radios) →
  Country (`CountryFilter` inline variant, D5/`§5.3`) → Sort by (radios). Sticky
  footer inside the panel: results-count text left, Done (`min-h-11`) right.
- Search and view toggle are **not** in the sheet (always visible in the sticky row).

### D7 — Sticky toolbar: desktop two rows, mobile one row, all under the fixed header

- Desktop (`md+`): wrapper `sticky top-16 z-40 bg-background/95 backdrop-blur-sm`
  (mobile base `top-14`), containing exactly:
  - Row 1 (`h-11` controls): local search (flex-1) · Type segmented · View segmented.
  - Row 2 (`h-11` controls): Status labelled select · Sort labelled select ·
    Country dropdown · result count (`ml-auto`, only when `total > 0`).
- Mobile: sticky wrapper contains **only** the one row: local search (flex-1) ·
  Filters trigger · View segmented. Pills and the result-count line are static below
  it (a tall sticky block of wrapped pills would eat the viewport).
- `z-40` keeps the toolbar below the header (`z-50`); the layout's `pt-14 md:pt-16`
  (E10) means `top-14 md:top-16` lands flush under the header. No `overflow-hidden`
  on the sticky wrapper (country dropdown must escape), no negative margins.

### D8 — Unified pills for every filter facet, wrap layout, per-pill + clear-all removal

Pills (each `min-h-11`, i.e. ≥44 px touch target):

| Facet | Shown when | Label | Remove action |
|---|---|---|---|
| Search | `localSearch.trim() ≠ ''` | `{search}: “{query}”` (CSS-truncated) | clear raw + debounced search |
| Type | `filterType ≠ 'ALL'` | `{type}: {movies\|tvSeries}` | reset `ALL` |
| Status | `filterStatus ≠ 'ALL'` | `{status}: {status name}` | reset `ALL` |
| Country | per selected code | country display name (existing behaviour) | remove that code |

- Sort and view get **no** pills — they are display preferences, not result filters.
- Layout: `flex flex-wrap` (wrap, not a scroll rail — hidden facets in a rail are
  undiscoverable; wrapped pills sit directly under the sticky bar).
- Every pill is a `<button>` with `aria-label={t('removeFilter', {filter: label})}`;
  the × glyph is `aria-hidden`. **Clear-all** button (`min-h-11`, text-sm, existing
  `clearFilters` key) resets search/type/status/country — **not** sort/view.
  Pills + clear-all render only when ≥1 facet is active (no empty-row height).

### D9 — Persistence: country-only localStorage, unchanged; no URL state

Keep `library-country-filter` exactly as today (`LibraryContent.tsx:81-87, 99-104`).
Type/status/search/sort/view are not persisted; no URL-param migration in this
bundle. Rationale: smallest honest slice; country persistence is existing,
working behaviour users may rely on; URL state is a separate design (shareable
links, back-button semantics) that earns its own spec.

### D10 — Labels, a11y, i18n: exact key list in §7 (18 new keys, en+th mirrored)

Every control gets a predictable accessible name (visible `<label>` for selects,
`role="group"`+`aria-label` for segmented groups, native radio groups in the sheet).
`CountryFilter` receives its label via the existing optional `label` prop
(`CountryFilter.tsx:19`) — `LibraryContent` passes `t('country')`, finally localising
the TH trigger. `MediaFilterBar` passes no label and keeps the English default —
pre-existing, out of scope (§11). Full key list with EN/TH copy: §7.

### D11 — Pending feedback: 300 ms debounce on local search; dim-on-refilter, skeleton only first load

- `localSearch` (immediate input state) → `debouncedSearch` via a 300 ms
  setTimeout effect mirroring TMDB search (E9); cleanup clears the timer. The fetch
  depends on `debouncedSearch` (trimmed), never on raw keystrokes.
- First load: existing skeleton grid. Refilter after first success: **keep current
  items rendered**, grid container gets `aria-busy` + `opacity-50` transition (no
  `pointer-events-none` — brief dim only, card controls stay usable). Load-more:
  button disabled while pending.
- Clear-all and search-pill removal also reset `debouncedSearch` immediately (no
  300 ms stale fetch after an explicit clear).

### D12 — Countries refetch loop fixed in the same change

Effect deps `[session, items]` → `[session]` (`LibraryContent.tsx:97`). `/countries`
is fetched once per mount/session instead of on every items change. Accepted
consequence: a newly added item's country may not appear in the panel until remount
(today's "freshness" was an accident of the loop, paid for with a request per
keystroke-refilter).

## 4. Chosen shape vs rejected alternative

| | A — Live-apply toolbar + sheet container (chosen) | B — Staged sheet + URL state + preview fetch (rejected) |
|---|---|---|
| State owners | LibraryContent owns all filter state; `LibraryFilterBar` is presentational + sheet open-state only | Draft state in sheet, URL as second source of truth, preview query |
| Mobile apply | Live (same setters); footer = last total + Done | "Show N results" button issues a preview fetch before applying |
| URL | Unchanged (country localStorage only) | Filters in search params (shareable, back-button) |
| Cost | 1 new component, 1 route contract change | Draft sync bugs, double requests, router churn on every keystroke |
| Why it lost | — | Two sources of truth for one filter set; preview fetch N-count is exactly the contextual-count API D5 defers. URL state remains a valid follow-up (§11), not this bundle. |

Infinite scroll was also rejected in favour of an explicit Load-more button (D2):
keyboard/AT-reachable, footer content stays reachable, and "Showing X of Y" is
honest by construction.

## 5. File plan (the whole slice)

| File | Change |
|---|---|
| `src/components/library/LibraryFilterBar.tsx` | **NEW.** Desktop two-row toolbar, mobile sticky row, pills row, mobile bottom sheet (D4–D8, D10, D11 pending props). |
| `src/components/library/LibraryContent.tsx` | Owns all filter/fetch/paging state (§6); deletes inline filter JSX (`:501-632`), quick-chips IIFE, countries-loop dep (D12); moves TMDB block below grid + shrink + stale-banner clear (D1); three-state empty/error rendering (H1, §7.3); Load-more section. Grid/list/card rendering unchanged. |
| `src/components/media/CountryFilter.tsx` | Add optional `variant?: 'dropdown' \| 'inline'` (default `'dropdown'`) and `showCounts?: boolean` (default `true`). Inline = search + list always rendered in-flow (heading rendered by caller), for the sheet. Dropdown behaviour byte-identical for `MediaFilterBar`. |
| `src/app/api/library/route.ts` | `offset` param; `{items,total,limit,offset}` response; title collator sort; total-order tiebreaker; remove DB title `orderBy` (D2, D3). |
| `src/messages/en.json`, `src/messages/th.json` | 18 new keys in `Library` namespace, mirrored (§7.1). |
| `src/app/api/library/route.test.ts` | Update bare-array expectations to object shape; add contract/total/offset/title/tiebreaker cases (§8). |

Explicitly **not** touched: `api/library/countries/route.ts`, `MediaFilterBar.tsx`,
`Header`/`BottomNav`/layout, `prisma/schema.prisma`, save/annotations routes,
TMDB search/save logic beyond D1 placement + banner clear.

### 5.1 `LibraryFilterBar` props (exact interface)

```ts
export type FilterType = 'ALL' | 'MOVIE' | 'TV';
export type LibrarySortBy = 'updatedAt' | 'rating' | 'title';
export type ViewMode = 'grid' | 'list';

type Country = {iso31661: string; name: string; movieCount: number;
                tvCount: number; totalCount: number};

type LibraryFilterBarProps = {
  locale: string;
  search: string;                       // raw localSearch (immediate)
  onSearchChange: (v: string) => void;
  filterType: FilterType;
  onFilterTypeChange: (v: FilterType) => void;
  filterStatus: string;                 // 'ALL' | WatchStatus
  onFilterStatusChange: (v: string) => void;
  sortBy: LibrarySortBy;
  onSortByChange: (v: LibrarySortBy) => void;
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
  countries: Country[];
  filterCountry: string[];
  onFilterCountryChange: (codes: string[]) => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  onClearAllFilters: () => void;
  resultTotal: number;                  // for "Showing X of Y" + sheet footer
  resultShown: number;                  // items.length
  isRefiltering: boolean;               // dims sheet footer count
};
```

Types are exported from `LibraryFilterBar.tsx` and imported by `LibraryContent`
(no circular import; `LibraryContent` deletes its inline union duplicates).
`LibraryFilterBar` internally owns only `sheetOpen` + trigger ref; it calls
`useTranslations('Library')` itself. Country display names use
`getDisplayName(code, name, locale)` as today.

### 5.2 Height/touch budget (all controls, both toolbars + sheet)

Every interactive element in the new bar is `min-h-11` (44 px): search input,
segmented buttons, selects, country trigger, Filters trigger, pills, clear-all,
radio rows, Load-more, Done. No `text-[11px] py-0.5` chips remain in Library.
Segmented styling language (surface/border shell, primary active) is preserved.

### 5.3 `CountryFilter` inline variant

`variant="inline"`: renders the search input + scrollable list (`max-h-64`) in-flow —
no trigger button, no absolute panel, no outside-click close. Reuses existing
`filtered`/`toggle` logic. `showCounts={false}` hides the per-country number span
(`CountryFilter.tsx:138-142`). Sheet section heading `<h3>{t('country')}</h3>` is
rendered by `LibraryFilterBar`, not by `CountryFilter`. Desktop continues to use
`variant="dropdown"` with `label={t('country')}` and `showCounts={false}`.

## 6. State & derived-data sketch (`LibraryContent`)

New state (existing filter state kept, same names where already present):

```ts
const PAGE_SIZE = 100;
const [debouncedSearch, setDebouncedSearch] = useState('');
const [total, setTotal] = useState(0);
const [nextOffset, setNextOffset] = useState(0);   // server rows fetched so far
const [isRefiltering, setIsRefiltering] = useState(false);
const [isLoadingMore, setIsLoadingMore] = useState(false);
const [libraryError, setLibraryError] = useState(false);
const [loadMoreError, setLoadMoreError] = useState(false);
const [reloadNonce, setReloadNonce] = useState(0); // Retry increments this
const fetchSeqRef = useRef(0);                     // stale-response guard
const hasSettledOnceRef = useRef(false);
```

Debounce (D11):

```ts
useEffect(() => {
  const id = setTimeout(() => setDebouncedSearch(localSearch), 300);
  return () => clearTimeout(id);
}, [localSearch]);
```

Derived (computed once in `LibraryContent`, passed down):

```ts
const trimmedSearch = debouncedSearch.trim();
const hasActiveFilters =
  filterType !== 'ALL' || filterStatus !== 'ALL' ||
  trimmedSearch !== '' || filterCountry.length > 0;
const activeFilterCount =
  (filterType !== 'ALL' ? 1 : 0) + (filterStatus !== 'ALL' ? 1 : 0) +
  (trimmedSearch !== '' ? 1 : 0) + filterCountry.length;
const hasMore = nextOffset < total;
```

Fetch (one function; page-0 = replace, load-more = append):

```ts
async function fetchPage(offset: number, append: boolean) {
  const seq = ++fetchSeqRef.current;
  if (append) setIsLoadingMore(true);
  else if (hasSettledOnceRef.current) setIsRefiltering(true);
  try {
    const params = new URLSearchParams();
    if (filterType !== 'ALL') params.set('entityType', filterType);
    if (filterStatus !== 'ALL') params.set('status', filterStatus);
    if (trimmedSearch) params.set('search', trimmedSearch);
    filterCountry.forEach((c) => params.append('country', c));
    params.set('sortBy', sortBy);
    params.set('locale', locale);
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(offset));
    const res = await fetch(`/api/library?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch library');
    const data = await res.json();               // {items,total,limit,offset}
    if (seq !== fetchSeqRef.current) return;     // stale: ignore entirely
    setTotal(data.total);
    setNextOffset(data.offset + data.items.length);
    if (append) {
      setItems((prev) => {
        const seen = new Set(prev.map((i) => `${i.entityType}:${i.entityId}`));
        return [...prev, ...data.items.filter(
          (i) => !seen.has(`${i.entityType}:${i.entityId}`))];
      });
      setLoadMoreError(false);
    } else {
      setItems(data.items);
      setLibraryError(false);
    }
  } catch {
    if (seq !== fetchSeqRef.current) return;
    if (append) setLoadMoreError(true);          // keep items; inline retry
    else setLibraryError(true);                  // H1: never silent, keep items
  } finally {
    if (seq !== fetchSeqRef.current) return;
    setIsLoading(false);
    setIsRefiltering(false);
    setIsLoadingMore(false);
    hasSettledOnceRef.current = true;
  }
}
```

Wiring rules:

- Page-0 effect: `useEffect(() => { void fetchPage(0, false); }, [session, filterType,
  filterStatus, trimmedSearch-as-debouncedSearch, filterCountry, sortBy, locale,
  reloadNonce])` — replace the existing effect (`:116-143`); `isLoading` starts
  `true`, so first load shows the skeleton.
- Load-more: `onClick` guards `if (isLoadingMore || !hasMore) return;` then
  `void fetchPage(nextOffset, true)`. Dedup key: `entityType:entityId` (D2).
- Retry (H1): `setReloadNonce((n) => n + 1)`. Load-more retry re-calls the same
  load-more handler.
- `onClearAllFilters`: sets type/status `ALL`, `localSearch ''`,
  **and** `setDebouncedSearch('')`, `filterCountry []`; sort/view untouched.
  Search-pill remove does the same for search only.
- Inline mutations (`updateStatus`/`updateEpisode`/`updateRating`) unchanged — they
  mutate `items` in place and never refetch (today's behaviour).
- `removeAnnotation` on success additionally: `setTotal((n) => Math.max(0, n - 1))`
  and `setNextOffset((n) => Math.max(0, n - 1))` — the row was displayed, so it
  matched the filters; decrementing keeps "Showing X of Y" honest and stops the
  next page from skipping the row that shifts up. (Watchlist rows have `id < 0` and
  are not removable — unchanged guard.)
- Session absent: existing early return (`signInRequired`) unchanged; fetch effect
  still guards `if (!session?.user) return;`.

Server comparator (D3), replacing `route.ts:305-315`:

```ts
const collator = new Intl.Collator(locale === 'th' ? 'th' : 'en',
                                     {numeric: true, sensitivity: 'base'});
const displayedTitle = (r) =>
  r.localizedTitle?.trim() ? r.localizedTitle
  : r.entityType === 'MOVIE' ? (r.movie?.title ?? '')
  : (r.tvSeries?.name ?? '');
const tiebreak = (a, b) =>
  a.entityType === b.entityType ? a.entityId - b.entityId
                                : a.entityType < b.entityType ? -1 : 1;
const sorted = [...filtered].sort((a, b) => {
  let primary = 0;
  if (sortBy === 'rating') {
    primary = (b.personalRating ?? -Infinity) - (a.personalRating ?? -Infinity);
  } else if (sortBy === 'title') {
    primary = collator.compare(displayedTitle(a), displayedTitle(b));
  } else {
    primary = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  }
  return primary && !Number.isNaN(primary) ? primary : tiebreak(a, b);
});
return NextResponse.json({
  items: sorted.slice(offset, offset + limit),
  total: filtered.length,
  limit,
  offset,
});
```

## 7. Layouts, copy, and honest states

### 7.1 Desktop layout sketch (`md+`)

```
┌─ Header (fixed, h-16, z-50) ───────────────────────────────────────────────┐
  My Library / subtitle
  ┌─ sticky top-16 z-40 bg-background/95 ──────────────────────────────────┐
  │ [🔍 Search your library… flex-1 h-11] [All|Movies|TV] [Grid|List]     │ row 1
  │ Status [All statuses ⌄]  Sort by [Last Updated ⌄]  [🌍 Country]  Showing X of Y │ row 2
  └────────────────────────────────────────────────────────────────────────┘
  [Type: Movies ×] [Status: Watching ×] [Search: “tar” ×] [Clear filters]   pills (wrap)
  ── grid / list (unchanged) ──
                    [ Load more ]          ← only when hasMore
  ── Add to My Library (TMDB, compact) ──
```

### 7.2 Mobile layout sketch (`<md`)

```
┌─ Header (fixed, h-14, z-50) ───────────────────────────────────────────────┐
  My Library
  ┌─ sticky top-14 z-40 bg-background/95 ──────────────────────────────────┐
  │ [🔍 Search… flex-1 h-11] [Filters•2] [Grid|List]                      │
  └────────────────────────────────────────────────────────────────────────┘
  Showing X of Y
  [pills wrap…] [Clear filters]
  ── 2-col grid ──
                    [ Load more ]
  ── Add to My Library ──
  ┌─ BottomNav (fixed, z-50) ──────────────────────────────────────────────┐

  Sheet (when open, z-[60], over everything incl. BottomNav):
  ┌──────────────────────────────────────────────────────────────────────┐
  │ Filters                                                       [×]    │
  │ Type        [All | Movies | TV Series]                               │
  │ Status      ( ) All statuses   (•) Watching  …  (radio rows, h-11)   │
  │ Country     [search countries…] [1…n country rows, max-h-64]         │
  │ Sort by     (•) Last Updated  ( ) Rating  ( ) Title                  │
  ├──────────────────────────────────────────────────────────────────────┤
  │ {total} results                                        [ Done ]      │
  └──────────────────────────────────────────────────────────────────────┘
```

### 7.3 Honest states (H1) — render precedence in `LibraryContent`

After the session guard, exactly one branch renders:

1. `isLoading` (first page-0 in flight, nothing settled) → existing skeleton grid.
2. `libraryError && items.length === 0` → **error state**: `loadError` headline +
   `loadErrorDescription` + Retry button (`min-h-11`, `role="alert"` on the text).
   Retry = `reloadNonce` increment (page-0 refetch).
3. `libraryError && items.length > 0` → normal grid **with** an alert banner above
   it (`loadError` + `loadErrorDescription` + Retry); stale items stay visible.
4. `items.length === 0 && hasActiveFilters` → **filtered-empty**: existing
   `noResults` ("No items match your filters") + new `noResultsDescription` +
   Clear-filters button (`clearFilters`, calls `onClearAllFilters`).
5. `items.length === 0 && !hasActiveFilters` → **true-empty**: existing `empty` /
   `emptyDescription` (unchanged copy; TMDB add section directly below invites the
   first add).
6. Otherwise grid/list. While `isRefiltering`, the grid wrapper carries
   `aria-busy="true"` + `opacity-50`.

A failed fetch must never reach branches 4/5. Load-more failure is separate:
`loadMoreError` shows its message + Retry under the grid, items untouched.

### 7.4 TMDB stale banner (rides with D1)

In `handleTmdbSearch` (`LibraryContent.tsx:146-178`), at the top after
`setTmdbQuery(query)`: if `query.trim()` is non-empty, `setTmdbSaveError(false)`
immediately — before the 300 ms debounce fires. The existing clear-button handler
(`:366`) already clears it; the empty-query early return (`:152-157`) already clears
it. No other TMDB logic changes; spec item is exactly this one-liner + placement.

### 7.5 i18n keys — 18 new keys in `Library` (both files, mirrored)

Reused as-is (no change): `all, movies, tvSeries, watched, watching, wantToWatch,
dropped, searchPlaceholder, empty, emptyDescription, noResults, sortBy,
sortUpdated, sortRating, sortTitle, movie, tv, gridView, listView, clearFilters,
remove, addToLibrary`.

| Key | EN | TH |
|---|---|---|
| `status` | `Status` | `สถานะ` |
| `statusAll` | `All statuses` | `ทุกสถานะ` |
| `type` | `Type` | `ประเภท` |
| `country` | `Country` | `ประเทศ` |
| `search` | `Search` | `ค้นหา` |
| `view` | `View` | `มุมมอง` |
| `filters` | `Filters` | `ตัวกรอง` |
| `filtersActive` | `{count} active filters` | `ตัวกรองที่เปิดอยู่ {count} รายการ` |
| `done` | `Done` | `เสร็จสิ้น` |
| `resultsCount` | `{count} results` | `{count} รายการ` |
| `showingResults` | `Showing {shown} of {total}` | `แสดง {shown} จากทั้งหมด {total} รายการ` |
| `loadMore` | `Load more` | `โหลดเพิ่มเติม` |
| `loadMoreError` | `Failed to load more results.` | `โหลดผลลัพธ์เพิ่มเติมไม่สำเร็จ` |
| `tryAgain` | `Try again` | `ลองใหม่อีกครั้ง` |
| `loadError` | `Couldn't load your library` | `โหลดคลังของคุณไม่สำเร็จ` |
| `loadErrorDescription` | `Check your connection and try again.` | `กรุณาตรวจสอบการเชื่อมต่อของคุณ แล้วลองใหม่อีกครั้ง` |
| `noResultsDescription` | `Try removing a filter or clearing all filters.` | `ลองลบตัวกรองบางรายการ หรือล้างตัวกรองทั้งหมด` |
| `removeFilter` | `Remove filter: {filter}` | `ลบตัวกรอง {filter}` |

Accessible-name assignments: local search input `aria-label={t('search')}`; TMDB
input `aria-label={t('searchTmdbPlaceholder')}` (reused); type/view segmented
groups `role="group" aria-label={t('type')}` / `{t('view')}` with
`aria-pressed` on buttons; status/sort selects labelled by visible `<label
htmlFor>`; sheet groups are native radio groups (`<fieldset>`/`<legend>` or
`role="radiogroup"` + `aria-label`); Filters trigger per D6; pills per D8.

## 8. API contract diff

Request: unchanged params (`entityType, status, search, country[], sortBy, locale,
limit`) + client now always sends `limit=100` and `offset`. Server gains `offset`
parsing (§6). Response:

```diff
- NextResponse.json(sorted.slice(0, limit))            // bare array, silent cap
+ NextResponse.json({
+   items: sorted.slice(offset, offset + limit),
+   total: filtered.length,
+   limit,
+   offset,
+ })
```

Invariants: `total` counts after status-gate/dedupe/country/search filtering
(everything `filtered` contains at `route.ts:301`), before slicing — it is the
honest denominator for "Showing X of Y". Per-item shape unchanged, so grid/list
rendering and card controls need no changes.

## 9. Verification plan (per `.opencode/skills/testing/SKILL.md`)

Gate commands are the repo's exact CI set. Component behaviour has no DOM harness
(`vitest.config.mts`: `environment: node`), so component criteria use
typecheck/build + the manual rows below — never invented test infrastructure.

### 9.1 Unit rows — `src/app/api/library/route.test.ts` (extend existing harness)

Mocking notes for the engineer: `userAnnotation.findMany` is called **twice** per
request (annotations, then `allAnnotations` keys at `route.ts:82-88`) — sequence
with `mockResolvedValueOnce` in call order or `mockImplementation` on the `select`
arg. Movie/TV rows must include `productionCountries: []`. Translation rows mirror
the real shape `Translation` → `{entityType, entityId, iso6391, data}` with `data`
a JSON string parseable by `getLocalizedField` (`translation-sync.ts:173+`) —
verify against `parseTranslationData` before writing fixtures. Asserting the first
`findMany` call's `orderBy` argument is legitimate: the saved query ordering is
only observable at that boundary (testing skill §2 carve-out).

| Criterion | Check | Red proof (pre-change route) | Command | Pass condition |
|---|---|---|---|---|
| H3 contract: object `{items,total,limit,offset}`, empty case | Update existing bare-request + valid-filter tests to object shape | Old route returns `[]` → `body.items` undefined | `npm test -- src/app/api/library/route.test.ts` | Body equals `{items:[], total:0, limit:100, offset:0}` |
| H3 total + slicing: 3 fixtures, `limit=2&offset=0` → 2 items, `total=3`; `offset=2` → 1 item; `offset=99` → `[]`, `total=3` | New tests, fixtures ordered by `updatedAt desc` | Old route: bare array capped at 2, no `total` field | same | As stated; echoed `limit`/`offset` match request |
| H3 total respects filters: `search` matching 1 of 3 titles → `total=1` | New test through search filter (`route.ts:284-301`) | Old route has no total to assert | same | `total=1`, item is the match |
| Offset parsing clamp: `offset=-5`, `offset=abc` → echoed `0`; `offset=1.9` → `1` | New tests | Old route ignores offset entirely | same | Echoed `offset` as stated |
| H2 title sort by displayed title (EN): entityIds ordered opposite to titles (`Beta` id 1, `Alpha` id 2), `sortBy=title` → Alpha first; first `findMany` `orderBy` is `{updatedAt:'desc'}` (entityId orderBy gone) | New test + boundary-arg assertion | Old route sorts by entityId → Beta first | same | Alpha first; `orderBy` arg has no `entityId` |
| H2 localized title preferred (TH): `locale=th`, translation `data` name sorts before another's English `movie.title` fallback | New test with translation mocks | Old route never looks at titles for ordering | same | TH-displayed title orders first |
| H2 numeric collator: `Title 2` before `Title 10` (`locale=en`) | New test | Plain/string sort places 10 first | same | `Title 2`, `Title 10` order |
| Tiebreaker total order: two items equal title (and a both-null rating pair), `limit=1` pages at offset 0/1 are disjoint, union = both, order = entityType↑ then entityId↑ | New tests (title + rating modes) | Old comparator: entityId-only / NaN rating diff → unstable or wrong order | same | Pages disjoint; stated order |
| Regressions: existing 400-validation tests (invalid status/entityType, auth 500) still pass unchanged | Existing tests untouched except shape updates | — (must stay green) | same | 400s before any prisma call; 500 on auth reject |

Red-first procedure (testing skill §3): write the new tests against the **current**
route first, run `npm test -- src/app/api/library/route.test.ts`, confirm failures
for the intended reasons (array vs object, entityId order), then implement §6/§8
and re-run to green, then the full suite.

### 9.2 Manual rows — components (dev server: `npm run dev`; signed-in account)

| # | Criterion | Steps | Pass condition |
|---|---|---|---|
| M1 | H1 error ≠ empty | DevTools → Network → request blocking `**/api/library?*` → reload `/library` | Error state (`loadError` + Retry), **not** "Your library is empty"; remove block → Retry loads grid |
| M2 | Filtered-empty vs true-empty | Apply a status filter matching nothing; then clear filters on an empty account (or search `zzz…`) | Filtered: `noResults` + description + Clear button; clear-all restores; true-empty copy only with zero active facets |
| M3 | Desktop layout + sticky | `/library` at ≥768 px, TH and EN; scroll grid | Two rows stick flush under header (`z-40` < header); labels Status/Sort by visible; Country trigger localized in TH; controls all `h-11` |
| M4 | Mobile sticky + sheet mechanics | <768 px viewport; tap Filters; change type/status/country/sort; Esc; backdrop tap; Done | Sheet `z-[60]` covers BottomNav; changes apply live (grid/footer update); Esc/backdrop/Done close; focus returns to trigger; body scroll locked while open; all rows ≥44 px |
| M5 | Sheet a11y | Keyboard only: Tab to Filters → Enter → Tab through sheet → Esc | `aria-expanded` flips, focus trapped in sheet, Esc closes, focus back on trigger |
| M6 | Pills unified | Set search + type + status + 2 countries | 5 pills (country ×2), each removes only its facet; clear-all resets all four, keeps sort/view |
| M7 | Debounce + pending dim | Network throttling Slow 3G; type in local search; change status select | One `/api/library` request ~300 ms after last keystroke; old items stay visible dimmed (`opacity-50`, `aria-busy`) during refilter; skeleton only on first load |
| M8 | Load more + counts | Account with >100 items if available: click Load more; check "Showing X of Y" (sticky row2 desktop / line mobile) and button disappearance at `X = Y`. If account ≤100: button absent, count honest — paging itself is proven by §9.1 | Append without duplicates; counts match `items.length`/`total`; ≤100 accounts unaffected |
| M9 | Countries fetched once (D12) | Network panel: load page, change several filters/sort | Exactly 1 `/api/library/countries` request per mount |
| M10 | TMDB demotion + stale banner | Scroll below grid: TMDB box present, compact; block `**/api/library/save**`, click a TMDB result → banner; type a new character | Banner clears immediately on typing (before debounce/results) |
| M11 | Title sort UI | Sort by Title in TH and EN | Order follows displayed (localized) titles; equal titles stable across Load-more pages |
| M12 | Country persistence preserved | Select a country, reload, clear it, reload | Selection restored from `library-country-filter`; cleared state persists as `[]` |

### 9.3 Gate (exact CI commands, testing skill §4)

```bash
npx prisma generate
npm run lint
npm run typecheck
npm test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres AUTH_SECRET=ci-test-secret-must-be-random-and-long-enough-12345 NEXTAUTH_SECRET=ci-test-secret-must-be-random-and-long-enough-12345 NEXTAUTH_URL=http://localhost:3000 TMDB_API_KEY=ci-test-key npm run build
```

Format only touched files: `npx prettier --write <file>` (repo-wide
`format:check` is not a gate). The `middleware`→`proxy` build warning on Next 16
is pre-existing and not a failure.

## 10. Blast radius

| Surface | Impact | Mitigation / check |
|---|---|---|
| `GET /api/library` response shape | Breaking (array → object) | Sole consumer is `LibraryContent.tsx:130` (E11); updated in the same commit; §9.1 contract tests |
| `CountryFilter` | New optional props only | Defaults preserve `MediaFilterBar` (movies/TV pages) behaviour exactly; variants tested manually in Library, dropdown regression is M3 |
| i18n | 18 keys × 2 locales | Mirrored table §7.5; missing-key runtime break avoided by adding both files in one commit; TH spot-check M3/M4 |
| localStorage | Key/format unchanged | M12 |
| DB / schema / env / CI | None | No migration; no new env |
| TMDB add flow | Placement + banner clear only | M10; save/search logic untouched |
| Grid/list/card controls | Unchanged rendering, `items` shape unchanged | typecheck/build + M3/M8 render check |
| Offset paging drift | Data changing between pages (inline edit, TMDB add, removal) can shift rows | Dedupe on append + total-order tiebreaker (D3) prevent duplicates; removal adjusts counters (§6). A row added mid-paging may appear only after refilter — accepted, noted in §12 |

## 11. Out of scope (explicit)

- Genre/year (or any new) facets; contextual per-option counts (needs aggregate API — D5).
- URL search-param state for library filters; persisting type/status/search/sort/view.
- Staged-apply sheet, "Show N results" preview fetch, swipe/drag-to-close.
- Infinite scroll (Load-more button instead, D2).
- TMDB section redesign beyond placement, shrink, heading, stale-banner clear (D1).
- `MediaFilterBar` changes (its quick-chips and English `Country` default stay).
- `/api/library/countries` endpoint changes (global counts remain; Library hides them).
- Card-level touch targets in grid/list items; inline-edit/refilter interplay beyond §6 counters.
- New test infrastructure (jsdom/Testing Library); sort-mode 400 validation.

## 12. Risks / open questions

- **TH collation with `sensitivity: 'base'`** groups titles differing only by
  tone marks at the primary level; the tiebreaker keeps order deterministic, which
  is the honest behaviour (spec'd, tested by tiebreaker row).
- **`session` dep (D12)** relies on next-auth session object identity; if it churns
  on refocus, countries refetch occasionally — still strictly better than per-items.
- **Inline status edits** can make a displayed row stop matching an active status
  filter until next refetch — pre-existing behaviour, preserved deliberately.
- **Account with >100 items** needed for M8's positive path; may not exist on the
  dev account — §9.1 unit rows carry the paging proof regardless.
- Open follow-ups (not blockers): URL state spec; contextual facet-count API;
  localising `MediaFilterBar`'s `CountryFilter` label via the same prop.

## 13. Acceptance criteria (executable, mapped to §9)

1. `/api/library` returns `{items,total,limit,offset}`; `total` is post-filter,
   pre-slice; paging is disjoint and complete across offsets in all sort modes —
   §9.1 contract/total/offset/tiebreaker rows, red→green.
2. Title sort orders by displayed (localized) title with numeric collation in
   EN and TH — §9.1 H2 rows + M11.
3. Failed fetch shows the error state with Retry, never the empty copy; filtered-
   empty and true-empty are distinct, each with its recovery action — M1, M2.
4. Desktop: two-row sticky toolbar under the header with visible Status/Sort-by
   labels and localized Country; mobile: one sticky row + live-apply bottom sheet
   (Esc, focus return/trap, scroll-lock, ≥44 px) — M3–M5.
5. Unified pills remove exactly one facet each; clear-all resets all facets but
   sort/view; quick-chips gone from Library — M6.
6. Local search debounces 300 ms; refilter dims in place, skeleton only first
   load — M7.
7. "Showing X of Y" is rendered from the server total; Load-more appends deduped
   pages until `X = Y` — §9.1 + M8.
8. `/countries` fetched once per mount; country localStorage behaviour unchanged —
   M9, M12.
9. TMDB add sits below the grid, compact, and its save-error banner clears on the
   next keystroke — M10.
10. Full gate (§9.3) green: lint, typecheck, test (report actual count), build.
