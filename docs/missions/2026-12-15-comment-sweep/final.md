# Mission: Repo-wide narrating-comment sweep — 2026-12-15

Requested by owner after the `testing` skill gained its comment guideline (§6: delete paraphrases, keep the why). Executed fully automatically across the whole repo in one pass.

## Result

- 91 tracked files changed, 5 insertions / 1,381 deletions. Every removed line is comment-only, except 5 code lines whose only change is a stripped trailing narration comment (code re-added verbatim).
- Comment counts (own grep, `^\s*//` lines): src non-test 805 → 162; block-comment lines 516 → 62; test files 18 → 18 (all 18 are why/boundary/mutation notes — none removed).
- Kept: all why/constraint comments (cache serialization, tiebreaker rationale, header-spoof preference, sync-lock invariant, deleted-user expiry...), all 3 eslint-disable directives, `@type` annotations, contract JSDoc with invariants (57 blocks), catch-swallow/dedupe-choice notes.
- Removed: JSX section labels restating next element, banner blocks, inline narration over next statement, one-line JSDoc paraphrasing declared names, descriptive component JSDoc listing visible JSX, file headers restating exported handlers, trailing paraphrases.

## Verification

- CEO-audited diff: removed non-comment lines = exactly the 5 trailing-comment code lines (4× `maxAgeSeconds` in next.config.mjs, 1× `useState` in LibraryContent); eslint directives intact 3/3; counts re-grepped identical to engineer report.
- Gate: lint exit 0, typecheck exit 0, test 114/114, build exit 0 (engineer); CEO re-ran lint + full test after sweep — green.
- Excluded: `generated/**`, lockfiles, docs/*.md, i18n JSON, node_modules/.next.

Decision log/script from the sweep session are in `/tmp/opencode/` (not committed) — per-line rationale available there during the session only.
