import { describe, it, expect } from 'vitest';
import { shouldBlockBannedApi } from './api-access';

describe('shouldBlockBannedApi', () => {
  it('blocks a banned user on a non-auth api path', () => {
    expect(shouldBlockBannedApi('/api/library', true)).toBe(true);
  });

  it('allows a banned user on auth sign-out', () => {
    expect(shouldBlockBannedApi('/api/auth/signout', true)).toBe(false);
  });

  it('allows a banned user on auth callbacks', () => {
    expect(shouldBlockBannedApi('/api/auth/callback/google', true)).toBe(false);
  });

  it('allows a banned user on the auth session endpoint', () => {
    expect(shouldBlockBannedApi('/api/auth/session', true)).toBe(false);
  });

  it('allows a non-banned user on an api path', () => {
    expect(shouldBlockBannedApi('/api/library', false)).toBe(false);
  });

  it('allows a page path for a banned user (page branch handles it)', () => {
    expect(shouldBlockBannedApi('/en/library', true)).toBe(false);
  });

  it('allows an api path when banned is undefined', () => {
    expect(shouldBlockBannedApi('/api/library', undefined)).toBe(false);
  });
});
