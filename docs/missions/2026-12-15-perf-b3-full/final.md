# Mission: B3-full — enable Next Image Optimization — 2026-12-15

## What shipped (commit a68fa61)

- `next.config.mjs`: `images.remotePatterns` for the three inventoried external hosts — `image.tmdb.org` (`/t/p/**`), `img.youtube.com` (`/vi/**`), `lh3.googleusercontent.com` (`/**`, runtime-only Google avatars). Serwist/NextIntl/standalone wiring untouched.
- `TmdbImage.tsx`: forced `unoptimized` pin removed (wrapper no longer blocks optimizer; callers may still pass unoptimized individually — none do).
- `profile/page.tsx`: avatar `<Image>` unoptimized removed (fixed 64px lh3 URL only).
- `MediaGallery.tsx`: `sizes="90vw"` added to lightbox (only clearly-missing sizes across 35 audited Image call sites; fixed-size sites get correct 1x/2x srcset per shipped docs).
- Call-site TMDB size segments unchanged (w342/w300/w185/w1280 as upstream source); browser now picks srcset candidates by `sizes`.

## Evidence

- Local: red (400 url not allowed pre-change) → green optimizer smoke (TMDB 256w WebP 13,508B vs 51,851B direct w342; YouTube 200); negative controls (example.com, wrong TMDB path) still 400 by pattern scoping. Gate lint/typecheck/test 129/build (webpack) exit 0.
- **CEO live verification post-push (production, Vercel sin1)**: `/_next/image?url=<TMDB w342 poster>&w=256&q=75` → 400 during deploy window → **200 image/jpeg 16,824B** (resized from 51,851B source); `w=640` → 200 28,791B. Optimizer upstream DNS works on Vercel — no revert needed. `/sw.js` also live-verified 200 (43,956B, application/javascript).
- Reviewer stage for this bundle: CEO live-check replaces it (endpoint behavior is the risk; code diff is 4 files/+13−6, gate green).

## Not checked / owed

- Browser-accept WebP negotiation (curl got JPEG; browsers send image/webp accept → WebP path is Next default behavior, fine either way).
- Logged-in Google avatar rendering through optimizer (lh3 pattern matched locally with fake path; real avatar only verifiable signed-in — owner check).
- Vercel image-optimization quota/usage on owner's plan (low-traffic personal site; monitor if posters ever 429).

## Next

Remaining queue in STATE.md: SearchBar dedupe assessment, ghost-session optional, Popular tiebreak DB spot-check (owner data), final manual-checks sweep list for owner.
