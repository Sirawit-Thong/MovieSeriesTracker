# Mission: Correctness bundle + i18n completion — 2026-12-15

## Part A — correctness (owner decisions applied)

| # | Change | Evidence |
|---|---|---|
| A1 | Sync-lock single-running-globally: markStale first (existing heartbeat semantics), then scan ALL running rows — any fresh row blocks (null, nothing touched); expired rows failed, then create. Concurrent movie/tv syncs no longer kill each other | `sync-lock.ts:27-50`; tests +4 acquire cases (`sync-lock.test.ts:195-244`), red-first quoted (created instead of null) |
| A2 | `upsertAnnotation` split payloads: create defaults `watchStatus:'WANT_TO_WATCH'` iff undefined; update raw (absent untouched, explicit null clears) | `user-queries.ts:61-77`; new `user-queries.test.ts` 3 cases, red-first |
| A3 | Deleted-user JWT expiry: refresh finds no dbUser → token id/sub/role/banned deleted → session has no identity → APIs 401, admin 403. Non-deleted path unchanged. Residual: client `useSession().status` may still read authenticated (no privileged client action found; server fails closed) — follow-up only | `config.ts:163-170,174-182` |
| A4 | AnnotationProvider clears error on successful mutation (setAnnotationData) | `AnnotationProvider.tsx:107-111` |
| A5 | pendingEditKey functional clear ×4 finally blocks | `LibraryContent.tsx:344,393,434,471` |
| A6 | Episode auto-status parity: resulting status mismatch under active filter → item removed + total/nextOffset decremented (mirrors updateStatus) | `LibraryContent.tsx:380-385` |

## Part B — i18n completion sweep

- Audit found hardcoded user-visible strings across header, library, country filter, listings, search, media components, watchlists, profile/login/register (whole pages), detail metadata titles, error/not-found, admin options. All replaced with mirrored en/th keys: **+112 keys/locale (410→522)**, then +1 (`annotation.remaining` for UserNotes character hint, found in review) = **523/523, symdiff ∅** (CEO script-verified post-fix).
- New namespaces: CountryFilter, Movies/TvSeries, People, WatchProviders, MediaGallery, Login, Register, Profile (31 keys). Reused: Navigation, Common, Search, Watchlist, annotation.
- Left intentionally: root not-found/global-error/offline (outside locale provider), proper nouns/TMDB names, numeric placeholder in SyncPanel, API error-body texts.
- TH spellings reviewer-caught and fixed by CEO-verified follow-up: บัณชี→บัญชี ×7, อย่างน้ย→อย่างน้อย ×2 (grep 0 hits), plus UserNotes "remaining" → key. Thai copy for new keys is fresh translation — native-speaker spot-check advised before relying on register/profile tone.

## Criteria vs evidence

| Criterion | Evidence | Verdict |
|---|---|---|
| A1–A6 behavior per owner decisions | Unit tests (sync-lock, user-queries, annotations auth) red→green; reviewer traced provider/JWT/episode paths | PASS |
| i18n: no known hardcoded literals remain in audited areas; key sets equal | Reviewer grep audit (only SyncPanel "0" + proper nouns remain); parity script 523=523 ∅ (CEO re-verified) | PASS |
| i18n changes are string-only (no logic smuggled) | Reviewer full-diff read; sign-out handler untouched, t.rich chunks correct both locales | PASS |
| Gate | lint/typecheck/test 96/build exit 0 (engineer; spelling follow-up re-ran lint/typecheck/test) | PASS |

Reviewer verdict: PASS after spelling must-fix round (fix verified directly by CEO: grep 0 + parity).

## Not checked / owed

- Manual browser pass: profile/login/register TH+EN visuals, sign-out tap-through (incl. /th), failed-save visuals, sheet/episode UI — no DOM harness in repo.
- A3 ghost-session client status (follow-up, server fails closed).
- Sync-lock TOCTOU race remains (pre-existing, admin-only callers; DA-level backstop out of scope).

## Files

38 tracked modified + 1 new test (`user-queries.test.ts`) + mission record. Full list in commit.

## Next

Backlog in STATE.md: test bundle (translation-sync first) → B3 images (DNS smoke gate) → B5 detail slim → P2 cleanup riders → PWA/prisma decisions.
