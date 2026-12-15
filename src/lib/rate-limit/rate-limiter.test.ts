import {describe, it, expect} from 'vitest';
import {createRateLimiter} from './rate-limiter';

function req(pathname: string, headers: Record<string, string> = {}) {
  return {
    nextUrl: {pathname},
    headers: {
      get(name: string) {
        return headers[name.toLowerCase()] ?? null;
      },
    },
  };
}

describe('createRateLimiter', () => {
  it('returns null and consumes nothing for non-/api paths', () => {
    const limiter = createRateLimiter({now: () => 1_000_000});

    expect(limiter.apply(req('/en/movies'))).toBeNull();
    expect(limiter.size()).toBe(0);
  });

  it('returns 429 with exact body and rate-limit headers once the limit is reached', async () => {
    const limiter = createRateLimiter({
      now: () => 1_000_000,
      limits: {'/api/search': {max: 2, windowMs: 60 * 1000}},
    });

    expect(limiter.apply(req('/api/search'))).toBeNull();
    expect(limiter.apply(req('/api/search'))).toBeNull();

    const res = limiter.apply(req('/api/search'));
    expect(res?.status).toBe(429);
    await expect(res!.json()).resolves.toEqual({
      error: 'Too many requests. Please try again later.',
    });
    expect(res!.headers.get('Retry-After')).toBe('60');
    expect(res!.headers.get('X-RateLimit-Limit')).toBe('2');
    expect(res!.headers.get('X-RateLimit-Remaining')).toBe('0');
    expect(res!.headers.get('X-RateLimit-Reset')).toBe('1060');
  });

  it('keys buckets per client IP so different IPs are independent', () => {
    const limiter = createRateLimiter({
      now: () => 1_000_000,
      limits: {'/api/search': {max: 2, windowMs: 60 * 1000}},
    });
    const ipA = {'x-vercel-forwarded-for': '203.0.113.1'};
    const ipB = {'x-vercel-forwarded-for': '198.51.100.7'};

    expect(limiter.apply(req('/api/search', ipA))).toBeNull();
    expect(limiter.apply(req('/api/search', ipA))).toBeNull();
    expect(limiter.apply(req('/api/search', ipA))?.status).toBe(429);

    expect(limiter.apply(req('/api/search', ipB))).toBeNull();
  });

  it('keys buckets per pathname even when paths share one prefix config', () => {
    const limiter = createRateLimiter({
      now: () => 1_000_000,
      limits: {'/api/search': {max: 1, windowMs: 60 * 1000}},
    });

    expect(limiter.apply(req('/api/search/foo'))).toBeNull();
    // Different full pathname = different bucket, despite the shared prefix config.
    expect(limiter.apply(req('/api/search/bar'))).toBeNull();
    expect(limiter.apply(req('/api/search/foo'))?.status).toBe(429);
  });

  it('prefers x-vercel-forwarded-for over a spoofed x-forwarded-for', () => {
    const limiter = createRateLimiter({
      now: () => 1_000_000,
      limits: {'/api/search': {max: 1, windowMs: 60 * 1000}},
    });

    expect(
      limiter.apply(req('/api/search', {
        'x-vercel-forwarded-for': '203.0.113.1',
        'x-forwarded-for': '1.1.1.1',
      })),
    ).toBeNull();
    // Same spoofed XFF but different vercel IP: independent bucket, not 429.
    expect(
      limiter.apply(req('/api/search', {
        'x-vercel-forwarded-for': '198.51.100.7',
        'x-forwarded-for': '1.1.1.1',
      })),
    ).toBeNull();
    // Same vercel IP again: limited, regardless of the spoofed XFF.
    expect(
      limiter.apply(req('/api/search', {
        'x-vercel-forwarded-for': '203.0.113.1',
        'x-forwarded-for': '9.9.9.9',
      }))?.status,
    ).toBe(429);
  });

  it('resets the window only strictly past resetAt (boundary pinned)', () => {
    let nowMs = 1_000_000;
    const limiter = createRateLimiter({
      now: () => nowMs,
      limits: {'/api/search': {max: 1, windowMs: 60 * 1000}},
    });

    expect(limiter.apply(req('/api/search'))).toBeNull();

    // Exactly at resetAt the old window still applies (strict > semantics).
    nowMs = 1_060_000;
    expect(limiter.apply(req('/api/search'))?.status).toBe(429);

    // One ms past resetAt a fresh window starts, then limits again.
    nowMs = 1_060_001;
    expect(limiter.apply(req('/api/search'))).toBeNull();
    expect(limiter.apply(req('/api/search'))?.status).toBe(429);
  });

  it('pins the production register limit: 5 pass, 6th is 429 with limit header 5', () => {
    const limiter = createRateLimiter({now: () => 1_000_000});

    for (let i = 0; i < 5; i++) {
      expect(limiter.apply(req('/api/auth/register'))).toBeNull();
    }
    const res = limiter.apply(req('/api/auth/register'));
    expect(res?.status).toBe(429);
    expect(res!.headers.get('X-RateLimit-Limit')).toBe('5');
  });

  it('sweeps only expired entries when size exceeds the threshold', () => {
    let nowMs = 1_000_000;
    const limiter = createRateLimiter({
      now: () => nowMs,
      limits: {'/api/x': {max: 2, windowMs: 1000}},
      sweepThreshold: 2,
    });

    expect(limiter.apply(req('/api/xa'))).toBeNull();
    expect(limiter.apply(req('/api/xc'))).toBeNull();
    nowMs = 1_000_600;
    expect(limiter.apply(req('/api/xb'))).toBeNull();
    expect(limiter.size()).toBe(3);

    // Past xa/xc reset (1_001_000) but not xb's (1_001_600): the new-key
    // apply sweeps xa/xc and keeps xb.
    nowMs = 1_001_001;
    expect(limiter.apply(req('/api/xd'))).toBeNull();
    expect(limiter.size()).toBe(2);

    // xb survived with its count: one more passes (count 2), next is 429.
    expect(limiter.apply(req('/api/xb'))).toBeNull();
    expect(limiter.apply(req('/api/xb'))?.status).toBe(429);
    // xa was evicted/expired: fresh window.
    expect(limiter.apply(req('/api/xa'))).toBeNull();
  });

  it('reset() clears all buckets', () => {
    const limiter = createRateLimiter({
      now: () => 1_000_000,
      limits: {'/api/search': {max: 1, windowMs: 60 * 1000}},
    });

    expect(limiter.apply(req('/api/search'))).toBeNull();
    expect(limiter.apply(req('/api/search'))?.status).toBe(429);

    limiter.reset();
    expect(limiter.size()).toBe(0);
    expect(limiter.apply(req('/api/search'))).toBeNull();
  });
});
