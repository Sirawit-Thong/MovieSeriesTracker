# Mission: Wave 2 — admin quick wins + registration flag — 2026-12-15

## What shipped

| # | Change | Evidence |
|---|---|---|
| 1 | Homepage cache purge: `unstable_cache` tags `['homepage']`; `revalidateTag('homepage', {expire:0})` after successful sync finish in admin sync (non-cancelled) + legacy `/api/sync`. Shipped 16.5 docs require 2-arg form (single-arg deprecated) | `page.tsx:130`; `admin/sync/route.ts:104-115`; `api/sync/route.ts:91-104` |
| 2 | Sync visibility: status API returns `lastHeartbeatAt`; SyncPanel shows started/elapsed/heartbeat age from existing 5s poll | `status/route.ts:18,27`; `SyncPanel.tsx:75-79,209-229` |
| 3 | Sync-history: status/entity/date filters (validated, date-only `dateTo` = exclusive next midnight), expandable `details` JSON (React text, truncated), per-row Rerun (entity mapping movie→movies etc., 409 surfaced inline) | `sync-logs/route.ts:60-70`; `sync-history/page.tsx` |
| 4 | Users: `?banned=` filter, `_count` annotations/watchlists + latest-login flattened `lastLoginAt` (single findMany include), page columns | `users/route.ts:38-71` |
| 5 | Media: `?staleDays=N` (null counts stale, invalid→400) + `?sortBy=lastFetchedAt` (nulls first), per-row Resync via existing `/api/sync` with busy/error/success states | `media/route.ts:29-41,65-121`; `media/page.tsx:58-70` |
| 6 | Dashboard: failed-syncs-7d + annotation/watchlist totals; dead `/api/admin/stats` deleted (zero callers re-grepped) | `admin/page.tsx:22-23,50` |
| 7 | CSV exports: `?format=csv` on login-logs + sync-logs (auth first, same filters, quoted escaping, dated attachment filenames), page export anchors from current filter state | `login-logs/route.ts:14-15,42,75-80`; `sync-logs/route.ts:48-49,79,101-106` |
| 8 | Registration flag: closed only when `ALLOW_REGISTRATION==='false'` (default open per owner). Credentials register 403 before create; UI links hidden when `NEXT_PUBLIC_ALLOW_REGISTRATION==='false'` (build-time). **Google gate implemented** in signIn callback: proven from shipped @auth/core that signIn denial happens BEFORE adapter user creation (no orphan bypass); existing linked-account/email users still sign in; credentials bypass; DB error fails closed | `register/route.ts:11-18`; `config.ts:144-164`; tests red→green (register flag) |
| 9 | Break-glass doc: DEPLOY.md manual password recovery (hashPassword + prisma snippet, JWT caveats accurate) | `DEPLOY.md:232-251` |

Gate: lint/typecheck/test 134/build exit 0 (incl. 5 new its: register flag, users banned where, sync-logs; red-first quoted). Reviewer: **PASS, commit-ready.**
Accepted semantics: register 403 fires for any valid-JSON payload when closed; direct /register visit still renders form (submit 403s); Google gate also blocks linking a NEW Google identity to a signed-in account while closed (cannot distinguish) — fail-safe direction.

## Not checked / owed

Manual UI pass: homepage refreshes after sync (cache purge live), SyncPanel ticking, history filters/details/rerun-409, users/media columns + resync lock conflict, dashboard cards, CSV downloads in browser, closed-flag E2E (rebuild with NEXT_PUBLIC_ALLOW_REGISTRATION=false + fresh Google account vs existing), break-glass script execution. Follow-ups noted: DEPLOY.md Google-gate wording precision, CSV formula-prefix neutralization (admin self-export, low), unbounded CSV rows accepted.

## Files

23 modified + 3 new test files + 1 deleted route (`api/admin/stats`) + `.env.example`/`DEPLOY.md` docs.

## Next

Wave 3 library depth (genre/year/rating filters, URL state, stats strip) per STATE.md queue.
