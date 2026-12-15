# Mission: Deleted-user session termination (ghost session) — 2026-12-15

## Problem

After the correctness bundle, a deleted user's JWT kept a truthy session (name/email/image, no id/role): server APIs correctly 401/403, but client `useSession().status` stayed `authenticated`, sliding-renewing indefinitely.

## Mechanism chosen (from shipped @auth/core 0.41.3 code)

`jwt` callback contract explicitly allows `Awaitable<JWT | null>`. Returning `null` on DB-miss: core session action leaves body null, cleans cookie chunks (maxAge 0), never re-signs; next request early-returns without token. Client status is pure session-body truthiness → `unauthenticated`, no loop (nothing auto-signs-in; no `authorized` callback; login/register are manual submits). Alternatives rejected with code evidence: session-callback null (type violation + server `auth()` resurrection via `??`, perpetual re-sign), session-callback empty object (truthy → still authenticated), jwt throw (sign-in becomes CallbackRouteError error-page redirect, outside contract), client-side signOut guard ( viable fallback but costlier + silent-failure mode; server-side null is atomic).

## Patch (config.ts only)

- Guard after sign-in block: `if (!token?.id) return user ? token : null;` — catches already-stripped ghost cookies from the previous deployed branch (id-keyed check alone would never fire for them). Legitimate tokens always carry custom id set at sign-in in same invocation (audited all 5 jwt call sites in shipped dist).
- DB-miss → `return null` (replaces delete-claims ghost branch). Found-user refresh and session callback unchanged.
- Traces verified: deleted → null body + cookie cleaned + APIs 401 (same server outcomes); ghost cookie → null via guard; normal → byte-identical refresh; banned → non-null token, banned semantics unchanged; new OAuth sign-in → row committed before jwt → normal cookie.

Gate: lint/typecheck/test 129/build (webpack) exit 0. No unit test (callback inline/unexported; proof = gate + shipped-code traces). CEO diff-verified (minimal hunk, only config.ts).

## Owed live smoke (owner)

Throwaway user: sign in → admin deletes user → reload shows signed-out UI + cookie gone; normal + banned regressions. DB-error path unchanged (findUnique throw propagates, pre-existing).

## SearchBar dedupe (assessed same round, deferred)

Architect assessment: merging Header search into SearchBar needs ~6 hidden axes (mode semantics flip, autofocus conflict desktop-never/mobile-on-open, size, placeholder copy, clear semantics, submit wiring) vs ≤2-3 prop cap; Library TMDB input worse (immediate-query coupling). Save ~35 duplicated lines at cost of prop explosion on highest-blast-radius surface (root layout, every page) with no component-test harness to prove identical behavior. Deferred until: header/search redesign targeting one behavior, component test harness lands, or primitive-extraction scoped as own mission with visual QA.
