# Mission: Wave 4 — per-episode tracking + admin audit log — 2026-12-15

## Schema (additive, prod apply = owner step)

- `EpisodeWatch` (userId cuid String, tvSeriesId Int, seasonNumber, episodeNumber, watchedAt; unique user+series+season+episode; FK cascades) and `AdminAuditLog` (actorId String? SetNull, action, targetType, targetId String?, metadata Json, createdAt; indexes action/createdAt/actor) in `prisma/schema.prisma`.
- Migration authored via `prisma migrate diff` (HEAD schema → new schema): `prisma/migrations/20261215130511_episode_watch_admin_audit/migration.sql` — 2 CREATE TABLEs, 5 indexes, 3 FKs, additive only. Repo has prior migration history + migration_lock (postgresql). **Owner step post-deploy: `npx prisma migrate deploy` with prod DATABASE_URL** (DEPLOY.md section added; do not mix db:push after). Until applied, code is dormant-safe: episode GET returns [], toggles error honestly (UI reverts), audit writes swallow+log, audit page shows empty.

## Episode tracking

- API: `GET /api/episode-watch?tvSeriesId=` (P2021 → `{items:[]}`), `POST /api/episode-watch/toggle` — single interactive `$transaction` (episode upsert/delete + count + total read + annotation read + scalar upsert atomic; any failure rolls back both, UI revert is truthful). Derivation (owner-confirmed precedence, test-pinned): count≥total>0 → WATCHED (overrides DROPPED); below total: WATCHED→WATCHING, WANT_TO_WATCH/null+count>0→WATCHING, DROPPED preserved, count==0 keeps status (WATCHED→WATCHING incl total null/0); no-annotation+watch creates explicit derived status; no-annotation unwatch writes nothing. Response carries full annotation row when written; SeasonList pushes it into annotation context (AddToLibraryButton/panel update without reload — reviewer F2 fix).
- UI: server prefetch watchedKeys on tv/[id] (both route variants), SeasonList render-time resync on series/keys change + `key={series.id}` at TvDetail (reviewer F1 fix — no cross-series stale ticks on soft navigation), per-episode toggles w/ aria-pressed, optimistic flip + snapshot revert, per-episode pending disable, season-scoped error alert, season progress text. Logged-out read-only as before.

## Admin audit

- `logAdminAction` helper (JSON round-trip sanitize, DbNull absent metadata, swallow+log never throws) wired after successful mutations: users role_update/ban/unban/delete (snapshots before delete), media.delete, watchlist.delete, annotation.delete, sync.start (after lock, target=syncLog id), sync.stop, legacy sync.item (after lock, {type,tmdbId,source:'legacy-sync'} — reviewer F3 fix). 409/not-locked paths unaudited.
- `GET /api/admin/audit-logs` filters (actor/action/dates validated) + pagination envelope mirroring login-logs, P2021 → empty shape; page `/admin/audit-logs` with filters + expanded details `<pre>` (React text only) + dashboard card link. Legacy `/api/sync` has no route test (ingestion import graph; helper itself tested) — accepted noted gap.

## Evidence

- Gate: lint/typecheck/test **168**/build exit 0 (CEO re-ran full suite: 168 passed). RED→green: new-module collection failures pre-implementation; F2 mutation (drop annotation from response) red; F5 derivation its incl DROPPED-complete, null-partial→WATCHING, WATCHED+total-null, season-0.
- Reviewer round 1: ISSUES (F1 stale SeasonList HIGH, F2 context staleness MED, F3 legacy sync unaudited MED, F4 non-transactional, F5 derivation edges) → all fixed above; CEO verified fix diff (route.ts country line was Wave3 — Wave4 fixes verified via engineer mutation quotes + CEO suite re-run).
- DEPLOY.md: migrate-deploy preferred, db:push mixing warned (history drift), dormant behavior described.

## Not checked / owed

Browser pass: episode toggle flows incl soft tv→tv navigation + annotation freshness, audit page visuals/filters, logged-out detail. Prod: owner runs migrate deploy post-push, then toggle/audit smoke. Capturing popular-title caps visuals (images>120 top-by-vote subset) owed.

## Files

25 tracked modified + 11 new (migration, 2 generated models, episode-watch routes+test, admin-audit lib+test, audit-logs route+test+page). Commits: feat(episodes) → feat(admin-audit) → docs.
