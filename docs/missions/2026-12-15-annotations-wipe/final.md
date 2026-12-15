# Mission: P0 annotations partial-POST wipe — 2026-12-15

## Bug

Partial `POST /api/annotations` (rating-only / notes-only / status-only) converted every absent field to `null` (`src/app/api/annotations/route.ts` pre-fix ~166-173) and `upsertAnnotation` spread that into the Prisma update — silently erasing sibling fields (e.g. rating a title wiped its watch status). Pre-existing on HEAD; production is live single-user, so this was destroying owner data.

## Criteria vs evidence

| # | Criterion | Evidence | Verdict |
|---|---|---|---|
| 1 | Red test first, failing for intended reason | `src/app/api/annotations/route.test.ts` (qa-tester): (a) rating-only, (b) status-only fail `expected null to be undefined`; (c) explicit-null clear passes as regression guard | PASS |
| 2 | Absent → omitted, explicit null → clears, uniform across all 6 optionals | `route.ts:154-186`: conditional `!== undefined` assignments mirroring PUT `[id]` semantics; watchDate explicit-null branch `:164-165` | PASS (reviewer) |
| 3 | Validation & contracts unchanged | Single hunk in POST payload construction only; guards untouched; `upsertAnnotation`/PUT/callers unchanged | PASS (reviewer) |
| 4 | Create-path safe | All 6 fields nullable (`prisma/schema.prisma:866-871`); omitted ≡ null on create, same as pre-fix | PASS (reviewer, static) |
| 5 | Full gate on final tree | 46/46 tests (7 files), lint, typecheck, build (60/60) all exit 0 (engineer) | PASS |

Reviewer verdict: **PASS, no must-fix** — commit as-is. Prettier whole-file deviation accepted (minimal-diff decision, same as prior mission).

## Not checked / risks

- Runtime Prisma behavior (undefined-omitted vs null on update, enum-null at DB layer) proven only statically + by PUT precedent — **post-deploy smoke test required**: set a rating, then change status, confirm rating survives (and vice versa) on live data.
- Explicit-null pinned by test only for `personalRating`; `watchDate` explicit-null branch covered by inspection, not a test case (reviewer nitpick, non-blocking).
- Not yet committed/deployed at time of writing — fix is live only after push to `main` (Vercel auto-deploy).

## Files

- `src/app/api/annotations/route.ts` (fix, 24+/9−), `src/app/api/annotations/route.test.ts` (new, 103 lines)

## Next

Commit (with the rest of the uncommitted bundle) → deploy → smoke test above. Remaining prioritized backlog in `STATE.md`.
