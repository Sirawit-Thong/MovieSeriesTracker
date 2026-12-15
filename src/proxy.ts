import createMiddleware from 'next-intl/middleware';
import {routing} from './i18n/routing';
import {NextResponse} from 'next/server';
import {auth} from './lib/auth/config';
import {shouldBlockBannedApi} from './lib/auth/api-access';
import {createRateLimiter} from './lib/rate-limit/rate-limiter';

const intlMiddleware = createMiddleware(routing);

const rateLimiter = createRateLimiter();

export const proxy = auth((request) => {
  const rateLimitResponse = rateLimiter.apply(request);
  if (rateLimitResponse) return rateLimitResponse;

  const user = request.auth?.user as
    | (Record<string, unknown> & {banned?: boolean})
    | undefined;

  if (shouldBlockBannedApi(request.nextUrl.pathname, user?.banned)) {
    return NextResponse.json({error: 'Account is banned'}, {status: 403});
  }

  if (request.nextUrl.pathname.startsWith('/api')) return NextResponse.next();

  // Banned users are bounced to the login page — except on the login page
  // itself, where redirecting would loop the page onto itself. Exempting
  // it lets a banned session reach the page (and its sign-out) instead.
  const lastSegment = request.nextUrl.pathname.split('/').pop();
  if (user?.banned && lastSegment !== 'login') {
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
};
