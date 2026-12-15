import createMiddleware from 'next-intl/middleware';
import {routing} from './i18n/routing';
import {NextResponse} from 'next/server';
import type {NextRequest} from 'next/server';
import {auth} from './lib/auth/config';
import {shouldBlockBannedApi} from './lib/auth/api-access';
import {getClientIp} from './lib/rate-limit/get-client-ip';

const intlMiddleware = createMiddleware(routing);

const rateLimitMap = new Map<string, {count: number; resetAt: number}>();

const RATE_LIMITS: Record<string, {max: number; windowMs: number}> = {
  '/api/auth/register': {max: 5, windowMs: 60 * 1000},
  '/api/auth/password': {max: 5, windowMs: 60 * 1000},
  '/api/search': {max: 30, windowMs: 60 * 1000},
  '/api/admin': {max: 60, windowMs: 60 * 1000},
};

const DEFAULT_RATE_LIMIT = {max: 60, windowMs: 60 * 1000};

function getRateLimitConfig(pathname: string) {
  for (const [path, config] of Object.entries(RATE_LIMITS)) {
    if (pathname.startsWith(path)) return config;
  }
  return DEFAULT_RATE_LIMIT;
}

function applyRateLimit(request: NextRequest): NextResponse | null {
  const {pathname} = request.nextUrl;

  if (!pathname.startsWith('/api')) return null;

  const ip = getClientIp(request.headers);
  const key = `${ip}:${pathname}`;
  const config = getRateLimitConfig(pathname);
  const now = Date.now();

  const entry = rateLimitMap.get(key);

  if (!entry || now > entry.resetAt) {
    if (rateLimitMap.size > 10000) {
      for (const [k, v] of rateLimitMap) {
        if (now > v.resetAt) rateLimitMap.delete(k);
      }
    }
    rateLimitMap.set(key, {count: 1, resetAt: now + config.windowMs});
    return null;
  }

  if (entry.count >= config.max) {
    return NextResponse.json(
      {error: 'Too many requests. Please try again later.'},
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((entry.resetAt - now) / 1000)),
          'X-RateLimit-Limit': String(config.max),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(Math.ceil(entry.resetAt / 1000)),
        },
      }
    );
  }

  entry.count++;
  return null;
}

export const middleware = auth((request) => {
  const rateLimitResponse = applyRateLimit(request);
  if (rateLimitResponse) return rateLimitResponse;

  const user = request.auth?.user as
    | (Record<string, unknown> & {banned?: boolean})
    | undefined;

  if (shouldBlockBannedApi(request.nextUrl.pathname, user?.banned)) {
    return NextResponse.json({error: 'Account is banned'}, {status: 403});
  }

  if (request.nextUrl.pathname.startsWith('/api')) return NextResponse.next();

  if (user?.banned) {
    const locale = request.nextUrl.pathname.startsWith('/th') ? 'th' : 'en';
    return NextResponse.redirect(new URL(`/${locale}/login?error=banned`, request.nextUrl));
  }

  return intlMiddleware(request);
});

export const config = {
  matcher: [
    '/((?!api|_next|_vercel|offline|.*\\..*).*)',
    '/api/:path*',
  ],
  runtime: 'nodejs',
};
