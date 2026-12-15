import { spawnSync } from 'node:child_process';
import createNextIntlPlugin from 'next-intl/plugin';
import withSerwistInit from '@serwist/next';

// A revision helps Serwist version a precached page. This
// avoids outdated precached responses being used.
const revision =
  (spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8' }).stdout ?? '').trim() ||
  crypto.randomUUID();

const withSerwist = withSerwistInit({
  // Setting additionalPrecacheEntries replaces the plugin's public-dir
  // glob, so the public files we want precached are listed here too.
  additionalPrecacheEntries: [
    { url: '/offline', revision },
    { url: '/manifest.json', revision },
    { url: '/icons/icon-192.png', revision },
    { url: '/icons/icon-512.png', revision },
  ],
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
  cacheOnNavigation: false,
});

const withNextIntl = createNextIntlPlugin();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Vercel handles its own tracing; standalone is for the Docker deployment.
  output: process.env.VERCEL ? undefined : 'standalone',
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'image.tmdb.org', pathname: '/t/p/**' },
      { protocol: 'https', hostname: 'img.youtube.com', pathname: '/vi/**' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/**' },
    ],
  },
};

export default withSerwist(withNextIntl(nextConfig));
