import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  fetchOnMiss: vi.fn(),
  upsertAnnotation: vi.fn(),
}));

vi.mock('@/lib/auth/config', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/ingestion/on-demand', () => ({
  fetchOnMiss: mocks.fetchOnMiss,
}));

vi.mock('@/lib/db/user-queries', () => ({
  upsertAnnotation: mocks.upsertAnnotation,
}));

const savedAnnotation = {
  id: 1,
  userId: 'test-user-id',
  entityType: 'MOVIE',
  entityId: 42,
  watchStatus: 'WATCHED',
};

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/library/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/library/save', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.fetchOnMiss.mockReset();
    mocks.upsertAnnotation.mockReset();

    mocks.auth.mockResolvedValue({ user: { id: 'test-user-id' } });
    mocks.fetchOnMiss.mockResolvedValue({ dbId: 42 });
    mocks.upsertAnnotation.mockResolvedValue(savedAnnotation);
  });

  it('rejects an invalid watchStatus with 400', async () => {
    const response = await POST(
      makeRequest({ entityType: 'movie', tmdbId: 123, watchStatus: 'NOT_A_STATUS' }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toContain('watchStatus');
    expect(mocks.fetchOnMiss).not.toHaveBeenCalled();
    expect(mocks.upsertAnnotation).not.toHaveBeenCalled();
  });

  it('accepts an uppercase MOVIE entityType', async () => {
    const response = await POST(
      makeRequest({ entityType: 'MOVIE', tmdbId: 123, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(savedAnnotation);
    expect(mocks.fetchOnMiss).toHaveBeenCalledWith('movie', 123);
    expect(mocks.upsertAnnotation).toHaveBeenCalledWith('test-user-id', 'MOVIE', 42, {
      watchStatus: 'WATCHED',
    });
  });

  it('returns 500 JSON when auth() rejects', async () => {
    mocks.auth.mockRejectedValue(new Error('auth unavailable'));

    const response = await POST(
      makeRequest({ entityType: 'movie', tmdbId: 123, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: 'Internal server error',
    });
    expect(mocks.fetchOnMiss).not.toHaveBeenCalled();
    expect(mocks.upsertAnnotation).not.toHaveBeenCalled();
  });

  it('defaults an absent watchStatus to WANT_TO_WATCH', async () => {
    const response = await POST(makeRequest({ entityType: 'movie', tmdbId: 123 }));

    expect(response.status).toBe(200);
    expect(mocks.upsertAnnotation).toHaveBeenCalledWith('test-user-id', 'MOVIE', 42, {
      watchStatus: 'WANT_TO_WATCH',
    });
  });
  it('returns 502 when fetchOnMiss rejects and does not upsert', async () => {
    mocks.fetchOnMiss.mockRejectedValue(new Error('tmdb unavailable'));

    const response = await POST(
      makeRequest({ entityType: 'movie', tmdbId: 123, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: 'Failed to fetch entity from TMDB',
    });
    expect(mocks.upsertAnnotation).not.toHaveBeenCalled();
  });

  it('returns 502 when fetchOnMiss resolves null and does not upsert', async () => {
    mocks.fetchOnMiss.mockResolvedValue(null);

    const response = await POST(
      makeRequest({ entityType: 'movie', tmdbId: 123, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: 'Failed to fetch entity from TMDB',
    });
    expect(mocks.upsertAnnotation).not.toHaveBeenCalled();
  });

  it('returns 500 when upsertAnnotation rejects', async () => {
    mocks.upsertAnnotation.mockRejectedValue(new Error('db unavailable'));

    const response = await POST(
      makeRequest({ entityType: 'movie', tmdbId: 123, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: 'Failed to save to library',
    });
    expect(mocks.fetchOnMiss).toHaveBeenCalledWith('movie', 123);
  });

  it('returns 401 when auth resolves null and calls neither boundary', async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await POST(
      makeRequest({ entityType: 'movie', tmdbId: 123, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
    expect(mocks.fetchOnMiss).not.toHaveBeenCalled();
    expect(mocks.upsertAnnotation).not.toHaveBeenCalled();
  });
});
