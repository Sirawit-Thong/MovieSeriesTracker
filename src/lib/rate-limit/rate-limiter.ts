import {NextResponse} from 'next/server';
import {getClientIp} from './get-client-ip';

export type RateLimitConfig = {max: number; windowMs: number};

/** Structural slice of NextRequest the limiter reads (mirrors getClientIp's header stub). */
export type RateLimiterRequest = {
  nextUrl: {pathname: string};
  headers: {get(name: string): string | null};
};

export type RateLimiterOptions = {
  now?: () => number;
  limits?: Record<string, RateLimitConfig>;
  defaultLimit?: RateLimitConfig;
  sweepThreshold?: number;
};

const DEFAULT_LIMITS: Record<string, RateLimitConfig> = {
  '/api/auth/register': {max: 5, windowMs: 60 * 1000},
  '/api/auth/password': {max: 5, windowMs: 60 * 1000},
  '/api/search': {max: 30, windowMs: 60 * 1000},
  '/api/admin': {max: 60, windowMs: 60 * 1000},
};

const DEFAULT_DEFAULT_LIMIT: RateLimitConfig = {max: 60, windowMs: 60 * 1000};

export function createRateLimiter(opts: RateLimiterOptions = {}) {
  const now = opts.now ?? Date.now;
  const limits = opts.limits ?? DEFAULT_LIMITS;
  const defaultLimit = opts.defaultLimit ?? DEFAULT_DEFAULT_LIMIT;
  const sweepThreshold = opts.sweepThreshold ?? 10000;

  const rateLimitMap = new Map<string, {count: number; resetAt: number}>();

  function getRateLimitConfig(pathname: string) {
    for (const [path, config] of Object.entries(limits)) {
      if (pathname.startsWith(path)) return config;
    }
    return defaultLimit;
  }

  function apply(request: RateLimiterRequest): NextResponse | null {
    const {pathname} = request.nextUrl;

    if (!pathname.startsWith('/api')) return null;

    const ip = getClientIp(request.headers);
    const key = `${ip}:${pathname}`;
    const config = getRateLimitConfig(pathname);
    const currentTime = now();

    const entry = rateLimitMap.get(key);

    if (!entry || currentTime > entry.resetAt) {
      if (rateLimitMap.size > sweepThreshold) {
        for (const [k, v] of rateLimitMap) {
          if (currentTime > v.resetAt) rateLimitMap.delete(k);
        }
      }
      rateLimitMap.set(key, {count: 1, resetAt: currentTime + config.windowMs});
      return null;
    }

    if (entry.count >= config.max) {
      return NextResponse.json(
        {error: 'Too many requests. Please try again later.'},
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((entry.resetAt - currentTime) / 1000)),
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

  return {
    apply,
    size: () => rateLimitMap.size,
    reset: () => rateLimitMap.clear(),
  };
}
