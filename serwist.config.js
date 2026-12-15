// @ts-check
import { spawnSync } from 'node:child_process';
import { serwist } from '@serwist/next/config';

// A revision helps Serwist version a precached page. This
// avoids outdated precached responses being used.
const revision =
  (spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8' }).stdout ?? '').trim() ||
  crypto.randomUUID();

export default serwist({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  // Prerendered HTML shells are not precached: they would be served by the
  // precache route before the NetworkOnly navigation rule in sw.ts, and
  // those routes need live API data anyway. /offline is precached below.
  precachePrerendered: false,
  additionalPrecacheEntries: [{ url: '/offline', revision }],
});
