# Perf B2 — Single-DOM MediaSection + genuinely different Popular data — 2026-12-15

Status: spec only, ready for engineer. Baseline: HEAD `5372d25` (B1 shipped: 1h
`unstable_cache` homepage unit, priority ~40→6 eager, library `PAGE_SIZE` 50).
Measured baseline (specialist): homepage 236 `<img>` tags / 70 unique posters,
118 hidden duplicates, ~2,929 DOM nodes, HTML 498KB.

**Answer first.** Two changes, three files, no schema change:

1. `MediaSection` renders each card **once**. The `hidden md:block` /
   `md:hidden` viewport branches die; one markup tree per `horizontal` variant
   uses responsive `md:` classes. Mobile keeps the owner-mandated 2-column
   grid for all variants; desktop keeps horizontal-scroll (Trending/Popular)
   or grid (TopRated) exactly as today.
2. Popular stops aliasing Trending. `getPopular*` becomes a tiered query:
   `voteCount desc` with quality floors, **excluding Trending tmdbIds in
   every tier**, so Popular ∩ Trending = ∅ by construction, with a floor-less
   final tier so Popular only shrinks if the whole catalog does.

## Owner decisions (given, not relitigated)

- Popular = genuinely different data (ข้อมูลต่างจริง) — not dropped, not same-as-Trending.
- Mobile homepage sections keep the 2-column grid (all variants).

---

## 1. Current state (grounded in HEAD code)

### MediaSection — `src/components/media/MediaSection.tsx`

- Props (`:6-23`): `title`, `items`, `type`, `horizontal?` (`:19`, default
  `false` at `:151`), `localizedTitles?`, `priority?` (`:22`, gated B1).
- `HorizontalScroll` (`:25-140`): scroll state `:37-38`, flip-guard refs
  `:40-41`, `checkScroll` `:43-56` (setState only on flip), effect `:58-68`,
  `scroll()` `:70-76` (measures `:scope > div` of the scroll container, `:73`).
  Buttons `:82-112`; scroll container `:115-120`; card wrapper `:122-125`
  class `w-[140px] md:w-[160px] flex-shrink-0 snap-start` (`:124`);
  priority `index < 4` (`:133`).
- Mobile branch (`:168-183`): `md:hidden px-4` > `grid grid-cols-2 gap-3`,
  `MediaCard` direct children, priority `index < 2` (`:179`).
- Desktop branch (`:186-214`): `hidden md:block`; horizontal →
  `max-w-7xl mx-auto` wrapping `HorizontalScroll` (`:188-194`); grid →
  `max-w-7xl mx-auto px-4` > `grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5
  xl:grid-cols-6 gap-3 md:gap-4` (`:197-198`), priority `index < 6` (`:208`).
- So every section renders `items` **twice** (3 `items.map` sites total:
  `:121`, `:170`, `:199`), one copy always `display:none`.

### Homepage — `src/app/[locale]/page.tsx`

- `SECTION_LIMIT = 20` (`:15`); page `force-dynamic` (`:17`); whole data unit
  in `unstable_cache` (`:58-110`), `keyParts ['homepage-data', locale,
  String(SECTION_LIMIT)]` (`:108`), `revalidate: 3600` (`:109`).
- Fetches 4 lists (`:60-66`): Trending + TopRated, movies + TV.
- **Popular reuses Trending arrays**: `popularMovies={data.trendingMovies}`
  (`:117-118`), with the stale comment at `:56-57`.
- `priority` set on the first section only (`:182`, Trending Movies);
  `horizontal` on Trending×2 + Popular×2 (`:180,:190,:199,:208`); TopRated×2
  omit it → grid (`:213-226`). Homepage is the **sole** `MediaSection` caller.
- Resolver input `allItems` (`:70-95`) feeds `resolveLocalizedTitles`
  (`:96-98`, B1 lean fast path); movies mapped via `toMovieMediaItem`
  (`:32-44`, ISO-string dates for cache serializability), TV via
  `toMediaItem` (`:19-30`).

### Queries — `src/lib/db/media-queries.ts`

- `MEDIA_SELECT` (`:10-17`, B1-trimmed): `id, tmdbId, title, posterPath,
  voteAverage, releaseDate`. `voteCount` is **not** selected (cards don't
  render it) — ordering/filtering by it in SQL needs no select change.
- `getTrendingMovies` (`:27-33`): `orderBy {popularity: 'desc'}`, `take: limit`.
- `getPopularMovies` (`:40-46`): exact alias of Trending (comment `:37`).
  TV mirrors: Trending `:68-83`, Popular `:89-104`, TopRated `:110-125`.
- `getPopular*` (db) has **no callers today** (grep: only definitions; the
  `client.getPopular*` hits in `src/lib/tmdb/client.ts` are the TMDB ingest
  client, unrelated). Signature change is safe; the new parameter is optional
  anyway.

### Schema — `prisma/schema.prisma` (real fields only)

| Model | popularity | voteAverage | voteCount | Indexes relevant |
|---|---|---|---|---|
| `Movie` (`:157`) | `Float?` `:169` | `Float?` `:178` | `Int?` `:179` | `popularity desc` `:206`, `voteAverage desc` `:207`; **no `voteCount` index** |
| `TvSeries` (`:364`) | `Float?` `:382` | `Float?` `:387` | `Int?` `:388` | `popularity desc` `:427`, `voteAverage desc` `:428` |

All three ordering fields are nullable. Floors (`gte`) exclude NULLs in SQL
(NULL comparisons are not true), which is why the Popular tiers below are
safe without explicit null handling.

### MediaCard / TmdbImage — untouched

`priority?` already threads `MediaSection → MediaCard` (`MediaCard.tsx:16`)
to `fetchPriority`/`loading` (`:55-56`). `sizes` is fixed
(`MediaCard.tsx:53`) and stays as-is in B2 (out of scope; B3 images mission).

---

## 2. Decisions

| # | Decision | Rationale (1–3 lines) |
|---|---|---|
| D1 | **Popular ordering: `voteCount desc`, tie `popularity desc`.** Trending keeps `popularity desc` untouched. | `voteCount` is a different signal (all-time crowd size vs TMDB recent popularity), so Popular is a different ranking, not just the next slice of Trending. Fields are real (`schema.prisma:179,388`). |
| D2 | **Popular excludes Trending tmdbIds (`notIn`) in every tier → Popular ∩ Trending = ∅ by construction.** Zero overlap tolerance. | Owner asked for genuinely different data; correlation between `voteCount` and `popularity` rankings is high, so ordering alone can't guarantee difference — exclusion can. |
| D3 | **Tiered floors with floor-less fallback** (table §3). Popular returns <20 only if catalog-per-type minus Trending <20; never backfilled from Trending. | Floors keep quality; fallback guarantees the section only starves when the catalog itself is exhausted. Backfilling Trending would silently break D2. |
| D4 | **Single DOM per variant, CSS-only.** `horizontal` (a prop) picks one of two single-tree shapes; breakpoints via `md:` classes. No `matchMedia`, no JS viewport branch. | Prop branching is hydration-safe and identical server/client; viewport JS branching risks mismatch/flash and keeps two logic paths. |
| D5 | **Scroll logic stays in `HorizontalScroll`, reused verbatim** (refs, flip-guard, effect, `scroll()`), rendered for all breakpoints within the horizontal shape. Buttons get `hidden md:flex`. | B1 flip-guard already proved; on mobile the grid container is non-scrollable so `checkScroll` just settles state once, buttons are CSS-hidden regardless. |
| D6 | **One priority rule: `priority && index < 4`** in both shapes. | First section's first row is the LCP candidate in both viewports: desktop horizontal already used `<4` (unchanged where LCP is measured); mobile goes 2→4 (first two grid rows, +2 eager — accepted cost, images below fold lazy-load anyway). Grid variant 6→4 only matters if a future caller sets `priority` there. Total eager `<img>` for section 1: exactly 4. |
| D7 | **Cache `keyParts` unchanged.** New key comes automatically from the changed function body. | Next 16 docs (`node_modules/next/dist/docs/app/api-reference/functions/unstable_cache.md:53`): the cache key already includes "the arguments and the stringified version of your function" plus `keyParts`. The page fn body changes (new fetches), so the stringified fn — and key — change even with identical `keyParts`. Closures (`locale`, `SECTION_LIMIT`) are already in `keyParts` (`page.tsx:108`) per the same doc. Note: this relies on the **page** fn body changing, which it does; a media-queries-only change would not bust the key. |
| D8 | **Popular ∩ TopRated overlap is tolerated.** No exclusion. | Owner constraint is Popular≠Trending only. TopRated (`voteAverage desc`) naturally overlaps both; excluding it too would complicate/starve Popular for no owner requirement. Expected img count (≈120) is about rendered cards, not global poster uniqueness. |

### Alternatives rejected

- **JS viewport branch (`matchMedia`/hook):** still one DOM tree if done
  right, but adds hydration mismatch + first-paint flash risk and a second
  way to do layout. CSS `md:` classes already express every current
  breakpoint difference. Rejected.
- **One mega-container for both variants** (grid on mobile, flex-or-grid on
  desktop in a single element): still 1× cards, but mixes `display:grid/flex`
  switching with per-variant wrapper differences in one class soup —
  highest regression risk, zero DOM saving over D4. Rejected; variant is
  prop-known, so two single-tree shapes are the smaller structure.

---

## 3. Popular query definition (exact) — `src/lib/db/media-queries.ts`

### Signatures

```ts
export async function getPopularMovies(limit = 20, excludeTmdbIds: readonly number[] = [])
export async function getPopularTvSeries(limit = 20, excludeTmdbIds: readonly number[] = [])
```

`getTrending*`, `getTopRated*`, `MEDIA_SELECT`, TV select lists: **unchanged**.

### Tier table (identical semantics for Movie and TvSeries)

Every tier: `where.tmdbId = { notIn: [...excludeTmdbIds, ...alreadyFetchedTmdbIds] }`
(`notIn: []` is valid Prisma and matches all rows, so no empty-check needed),
`take: limit - results.length`, stop as soon as `results.length >= limit`.

| Tier | Extra `where` | `orderBy` | Purpose |
|---|---|---|---|
| 1 | `voteAverage: {gte: 7}`, `voteCount: {gte: 500}` | `[{voteCount: 'desc'}, {popularity: 'desc'}]` | Quality Popular: widely-voted, well-rated |
| 2 | `voteAverage: {gte: 6}`, `voteCount: {gte: 100}` | same as tier 1 | Fill remainder with relaxed quality |
| 3 | *(none — exclusion only)* | `{popularity: 'desc'}` | Guarantee fill to catalog extent (same ordering/null behaviour as Trending) |

Constants (module-private, near the Popular functions, with a comment):
`POPULAR_MIN_VOTE_AVERAGE = 7`, `POPULAR_MIN_VOTE_COUNT = 500`,
`POPULAR_RELAXED_MIN_VOTE_AVERAGE = 6`, `POPULAR_RELAXED_MIN_VOTE_COUNT = 100`.

Algorithm per function (sequential tiers, only on cache miss):

1. `excluded = [...excludeTmdbIds]`, `results = []`.
2. For each tier in order: if `results.length >= limit` stop; query with
   `tmdbId: {notIn: excluded}`, tier floors, tier order,
   `take: limit - results.length`; append rows; push their `tmdbId`s onto
   `excluded`.
3. Return `results` (length ≤ `limit`; < limit only if tiers exhausted).

Engineer may write this as three sequential blocks or a small loop — the
table above is the contract, code shape is free. Use inline `where`/`orderBy`
literals inside each `findMany` (no new Prisma-type imports; file currently
imports only `prisma`). TV mirror differs only in delegate
(`prisma.tvSeries`), select (existing TV select `:70-79`, which also carries
`backdropPath/overview/firstAirDate` for the page mapper), and field names
in the returned rows — tier `where`/`orderBy` use the same field names on
both models.

Doc comments on both functions must be rewritten: remove "Alias for
trending" (`:37`), state voteCount ordering + floors + exclusion guarantee.

---

## 4. Homepage cached unit — `src/app/[locale]/page.tsx`

Inside the existing `unstable_cache` fn (`:59-107`), `keyParts` and
`revalidate` unchanged (D7):

1. **Phase 1 (unchanged):** existing 4-list `Promise.all` (`:60-66`).
2. **Phase 2 (new, sequential — depends on phase 1 ids):**
   ```ts
   const [popularMovies, popularTv] = await Promise.all([
     getPopularMovies(SECTION_LIMIT, trendingMovies.map((m) => m.tmdbId)),
     getPopularTvSeries(SECTION_LIMIT, trendingTv.map((t) => t.tmdbId)),
   ]);
   ```
3. **Resolver input:** add popular entries to `allItems` (`:70-95`) in the
   same shapes (`movie`: `id/tmdbId/title/type`; `tv`: `id/tmdbId/name/type`).
   Resolver dedupes by `type:tmdbId` (B1), so TopRated overlap is harmless;
   Popular is disjoint from Trending anyway.
4. **Return object:** add
   `popularMovies: popularMovies.map(toMovieMediaItem)`,
   `popularTv: popularTv.map(toMediaItem)`.
   (`toMovieMediaItem` is typed off `getTrendingMovies` (`:33`); Popular
   returns the identical `MEDIA_SELECT` shape, so it type-checks as-is —
   no mapper change.)
5. **Wiring:** `popularMovies={data.popularMovies}`,
   `popularTv={data.popularTv}` replacing `:117-118`. Replace stale comment
   `:56-57` with: Popular is fetched separately (voteCount-ranked, Trending
   ids excluded — see media-queries).
6. **Imports:** add `getPopularMovies`, `getPopularTvSeries` to the
   media-queries import (`:7-13`).

Cost: cache miss = 6 list queries in 2 rounds (was 4 in 1). Cache hit = 0
(unchanged, 1h). Acceptable.

---

## 5. Single-DOM MediaSection (exact class recipes)

`MediaSectionProps` unchanged. `MediaSection` branches **only** on the
`horizontal` prop; each branch maps `items` **once**. Section header
(`:159-165`) and empty-guard (`:155`) verbatim. `MediaCard` props per item
verbatim in both shapes (title resolution, `releaseDate ?? firstAirDate`),
except priority threshold (D6: `index < 4` everywhere).

### Shape H — `horizontal=true` (keeps `HorizontalScroll` as-is internally, restyled)

`HorizontalScroll` keeps: component signature/props (incl. `priority`),
`scrollRef`/`canScroll*` state + flip-guard refs (`:36-41`), `checkScroll`
(`:43-56`), effect (`:58-68`), `scroll()` (`:70-76`), both buttons' SVGs,
gradients, aria-labels, and hover classes — all verbatim except the three
class changes marked ✎:

- Outer (`:79`): `relative group/scroll` → ✎ **`relative group/scroll max-w-7xl mx-auto`**
  (absorbs the old desktop wrapper `:188`; below `md` the cap is unreachable
  since `max-w-7xl` = 1280px > viewport, so mobile rendering is unchanged).
- Buttons (`:85-88`, `:102-105`): class `... w-12 flex items-center ...` →
  ✎ **`w-12 hidden md:flex items-center justify-center`** (rest verbatim).
  Buttons remain conditionally rendered by `canScrollLeft/Right`; below
  `md` they are `display:none` regardless of state.
- Scroll container (`:115-120`, keeps `ref={scrollRef}`) — replace className
  with exactly:
  ```
  grid grid-cols-2 gap-3 px-4 md:flex md:overflow-x-auto md:scroll-smooth md:snap-x md:snap-mandatory md:pb-4 [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [-ms-overflow-style:none] [scrollbar-width:none]
  ```
  Provenance: mobile `grid grid-cols-2 gap-3` + `px-4` from `:168-169`;
  desktop `flex gap-3 overflow-x-auto scroll-smooth snap-x snap-mandatory
  pb-4 px-4` + scrollbar-hide from `:117-119`, now `md:`-prefixed where
  desktop-only. `gap-3`/`px-4`/scrollbar-hide need no prefix (identical in
  both old branches). `md:flex` overrides `grid` ≥md (media-query display
  wins; `grid-cols-2` is inert under flex).
- Card wrapper (`:122-125`, `key={item.id}` kept) — replace className with
  exactly: **`w-full md:w-[160px] md:flex-shrink-0 md:snap-start`**
  (mobile: fills the grid column — replacing the old direct-child stretch
  and the dead-on-mobile `w-[140px]`; desktop: exact old `:124` md values).
  Direct-children-of-container invariant preserved, so `scroll()`'s
  `:scope > div` selector (`:73`) still measures a card wrapper
  (160px on desktop; the button that invokes it is desktop-only).
- Priority (`:133`): `index < 4` — **unchanged** here.

`MediaSection` horizontal branch becomes just
`<HorizontalScroll items type localizedTitles priority />` (drop the
`:188` wrapper div and the `:186` `hidden md:block`).

Flip-guard on mobile: container is a non-scrollable grid, so the mount
effect's `checkScroll` settles `canScrollRight` to `false` once; buttons
stay CSS-hidden, and the existing `resize` listener (`:63`) recomputes on
crossing to desktop. No code change needed — this is D5's accepted behaviour.

### Shape G — `horizontal=false` (TopRated)

Single tree replacing both old branches:

```tsx
<div className="max-w-7xl mx-auto px-4">
  <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 md:gap-4">
    {items.map((item, index) => (
      <MediaCard key={item.id} /* same props as today */ priority={priority && index < 4} />
    ))}
  </div>
</div>
```

Provenance: outer = old desktop `:197` (also matches old mobile `px-4`
`:168`; cap unreachable <md). Inner: `grid-cols-2 gap-3` from mobile
`:169`; `md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 md:gap-4` from desktop
`:198`. Deliberate deviation: old desktop base `grid-cols-3` dropped — it
only existed in the hidden-on-mobile branch; owner decision (mobile =
2 cols) governs <md. No wrapper divs (both old branches used direct
`MediaCard` children), no scroll hooks/buttons. Priority `index < 6`
(`:208`) → ✎ **`index < 4`** (D6).

### Layout sketch

```
MOBILE (<md) — all 6 sections identical shape:
  ┌ Popular Movies ─────────────────────┐    ┌ Top Rated Movies ─────────────┐
  │ ┌───────┐ ┌───────┐                 │    │ ┌───────┐ ┌───────┐           │
  │ │ card  │ │ card  │  2-col grid     │    │ │ card  │ │ card  │  2-col grid │
  │ └───────┘ └───────┘                 │    │ └───────┘ └───────┘           │
  │ ┌───────┐ ┌───────┐    … ×20        │    │ ┌───────┐ ┌───────┐   … ×20   │
  └─────────────────────────────────────┘    └───────────────────────────────┘

DESKTOP (≥md) — Trending/Popular: horizontal scroll, buttons on hover
  ┌ Popular Movies ─────────────────────────────────────────────────────────┐
  │ ◀ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ▶   160px + snap + gap-3    │
  └─────────────────────────────────────────────────────────────────────────┘
DESKTOP (≥md) — TopRated: grid 4 cols (md) / 5 (lg) / 6 (xl)
  ┌ Top Rated Movies ───────────────────────────────────────────────────────┐
  │ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐                         │
  └─────────────────────────────────────────────────────────────────────────┘
```

---

## 6. File plan

| File | Change | Effort | Risk |
|---|---|---|---|
| `src/components/media/MediaSection.tsx` | Delete mobile/desktop branches (`:167-214` region); restyle `HorizontalScroll` (3 ✎ class changes); new Shape G; priority `<4` both shapes | M (~70 lines removed, ~30 added) | **Medium** — `grid`→`md:flex` switch, button visibility, `:scope > div` invariant. No logic changes. |
| `src/lib/db/media-queries.ts` | Rework `getPopularMovies` (`:40-46`) + `getPopularTvSeries` (`:89-104`) to §3 tiers; constants; doc comments | S–M | Low–med — tier-fill semantics; no other callers; Trending untouched. |
| `src/app/[locale]/page.tsx` | Imports; phase-2 popular fetch; resolver `allItems` +2; return +2 fields; wiring `:117-118`; comment `:56-57` | S | Low — type compat verified in §4.4; cache key self-busts (D7). |
| `MediaCard.tsx`, `TmdbImage.tsx`, `schema.prisma`, messages | **No change** (explicit non-goals) | — | — |

Order of implementation: media-queries first (page depends on signatures),
then page, then MediaSection. Each step typechecks independently if page is
done second — or do all three then run the gate.

---

## 7. Verification (testing skill: one row per criterion)

No component test harness exists (`vitest.config.mts` = `environment: 'node'`,
no jsdom/Testing Library) — do not invent one mid-change. This is a refactor +
query-construction change: the executable red/green proof is the static grep
set below (all red on HEAD code) plus the CI gate, plus post-deploy live
counts. A unit test that never went red proves nothing; these greps do.

| # | Criterion | Check | Red (HEAD) | Command | Pass |
|---|---|---|---|---|---|
| V1 | Single DOM per section | Count render sites | 3 maps (`:121,:170,:199`) | `grep -n 'items.map' src/components/media/MediaSection.tsx` | Exactly **2** (Shape H + Shape G) |
| V2 | No viewport JS/CSS branches | Grep old wrappers | `md:hidden` + `hidden md:block` present | `grep -nE 'md:hidden\|hidden md:block' src/components/media/MediaSection.tsx` | **0 matches** |
| V3 | Popular ≠ Trending data | Construction (§3 `notIn`) + wiring grep | `page.tsx:117-118` reuses trending arrays | `grep -n 'popularMovies=' 'src/app/[locale]/page.tsx'` | Wired to `data.popularMovies`; `notIn` present in all tiers of both `getPopular*` |
| V4 | Gate green | CI-mirror gate (testing skill §4) | — | `npm run lint && npm run typecheck && npm test` + build with dummy env (exact line in testing skill §4) | All exit 0; test count unchanged (77 at B1/B2 baseline — report actual) |
| V5 | Img-tag count halved | Post-deploy live fetch (homepage is `force-dynamic`, build won't prerender it) | 236 (baseline) | `curl -s https://<prod-host>/en \| grep -o '<img' \| wc -l` (repeat `/th`) | **≤120** (6 sections × 20; fewer only for null-posters, which render a div). Note: poster URLs may still repeat *across* sections via TopRated overlap (D8) — the criterion is total count, not global uniqueness |
| V6 | Popular∩Trending = ∅ live | Manual visual | Popular section = Trending section verbatim | Compare Trending Movies vs Popular Movies (and TV pair) on prod | No shared title in either pair |
| V7 | Visual matrix | Manual, devtools/device | — | `npm run dev`; widths 390px + ≥1280px; locales `/en`, `/th` | Mobile: all sections 2-col grid, no section-level horizontal scroll, no visible scroll buttons. Desktop: H sections scroll (buttons hover, click advances ~3 cards, snap); TopRated grid 4/5/6 cols at md/lg/xl. TH titles localized in Popular too (resolver fed) |
| V8 | Cache behaviour | Code (D7) + ownerprod load | — | 1st load post-deploy = miss (new key), 2nd within 1h = hit | No stale pre-deploy payload served under new key; no keyParts change in diff |

Optional DB-side proof for V6 if owner has prod read access: compare
`tmdbId` sets of the two page sections' hrefs (`/movie/<id>`, `/tv/<id>`)
in the fetched HTML per section block — manual slicing, CEO/owner's call.

Blast radius: `MediaSection` sole caller is homepage (grep-verified);
`getPopular*` (db) sole caller becomes homepage; `getTrending*` untouched so
Trending sections byte-identical. Library `PAGE_SIZE` 50 change (HEAD) is in
an untouched file — V4 test count guards it.

---

## 8. Rollback & risks

- **Rollback:** revert the 3 files. Cache: reverting restores the old
  stringified fn (`page.tsx`) → old key; if that entry is still within its
  3600s it serves a payload consistent with the reverted code, else it's a
  clean miss. No data migration to undo.
- **Visual risk (main):** `grid … md:flex` container — if `md:overflow-x-auto`
  or snap classes regress, desktop H sections show a wrapped grid instead of
  a scroll row. V7 catches it; classes are copied from the working branch.
- **Card width mobile:** `w-full` in a 2-col grid — at 320px viewport the
  column is ~138px; old dead `w-[140px]` would have overflowed, `w-full`
  cannot. `MediaCard` `sizes` attr (50vw mobile) stays approximately right.
- **`voteCount` has no index** (`schema.prisma:206-207,427-428`): tier queries
  sort on cache miss only (≤ hourly), catalog-scale cost is trivial.
  Revisit only at much larger catalog. No migration in B2.
- **Catalog < 40/type:** Popular renders <20 (or section vanishes if 0, via
  existing `:155` guard). Accepted per D3 — never backfilled from Trending.
- **≤1h staleness** of all homepage sections: pre-existing B1 tradeoff,
  unchanged.

## 9. Acceptance (definition of done)

1. V1–V4 pass locally (2 maps, 0 viewport wrappers, disjoint wiring, gate green).
2. Popular semantics exactly per §3 tier table, both models; Trending queries untouched (diff-empty).
3. `keyParts`/`revalidate` diff-empty; `page.tsx` fn body changed (D7 self-bust).
4. Class strings in §5 copied exactly (only ✎ deviations); scroll logic, buttons' behaviour, header, props unchanged.
5. V5–V7 recorded post-deploy by CEO/owner: img count ≤120 per locale, Popular∩Trending visual-empty, manual matrix signed off.

## Open questions

None blocking. (Catalog size per type is unknown to this spec — D3 fallback
makes the answer non-blocking either way.)
