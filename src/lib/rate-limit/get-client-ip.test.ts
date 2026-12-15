import { describe, it, expect } from 'vitest';
import { getClientIp } from './get-client-ip';

function headersFrom(values: Record<string, string | null>) {
  return {
    get(name: string) {
      return values[name.toLowerCase()] ?? null;
    },
  };
}

describe('getClientIp', () => {
  it('prefers the first x-vercel-forwarded-for hop over spoofed x-forwarded-for', () => {
    const ip = getClientIp(
      headersFrom({
        'x-vercel-forwarded-for': '203.0.113.1, 10.0.0.1',
        'x-forwarded-for': '1.2.3.4',
        'x-real-ip': '9.9.9.9',
      }),
    );

    expect(ip).toBe('203.0.113.1');
  });

  it('falls back to x-real-ip when there is no x-vercel-forwarded-for', () => {
    const ip = getClientIp(
      headersFrom({
        'x-real-ip': '9.9.9.9',
        'x-forwarded-for': '1.2.3.4',
      }),
    );

    expect(ip).toBe('9.9.9.9');
  });

  it('falls back to the first x-forwarded-for hop', () => {
    const ip = getClientIp(
      headersFrom({
        'x-forwarded-for': '1.2.3.4, 5.6.7.8',
      }),
    );

    expect(ip).toBe('1.2.3.4');
  });

  it('trims whitespace around the first hop', () => {
    const ip = getClientIp(
      headersFrom({
        'x-vercel-forwarded-for': '  203.0.113.1 , 10.0.0.1',
      }),
    );

    expect(ip).toBe('203.0.113.1');
  });

  it('falls through an empty x-vercel-forwarded-for to x-real-ip', () => {
    const ip = getClientIp(
      headersFrom({
        'x-vercel-forwarded-for': '   ',
        'x-real-ip': '9.9.9.9',
        'x-forwarded-for': '1.2.3.4',
      }),
    );

    expect(ip).toBe('9.9.9.9');
  });

  it("returns 'anonymous' when no client-ip header is present", () => {
    expect(getClientIp(headersFrom({}))).toBe('anonymous');
  });

  it("returns 'anonymous' when all client-ip headers are empty", () => {
    const ip = getClientIp(
      headersFrom({
        'x-vercel-forwarded-for': '',
        'x-real-ip': '  ',
        'x-forwarded-for': ' , 1.2.3.4',
      }),
    );

    expect(ip).toBe('anonymous');
  });
});
