import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getAnnotation: vi.fn(),
  getUserAnnotations: vi.fn(),
  upsertAnnotation: vi.fn(),
}));

vi.mock('@/lib/auth/config', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/db/user-queries', () => ({
  getAnnotation: mocks.getAnnotation,
  getUserAnnotations: mocks.getUserAnnotations,
  upsertAnnotation: mocks.upsertAnnotation,
}));

const savedAnnotation = {
  id: 1,
  userId: 'test-user-id',
  entityType: 'MOVIE',
  entityId: 42,
  watchStatus: 'WATCHED',
  personalRating: 4,
  currentEpisode: null,
  totalEpisodes: null,
  notes: null,
  watchDate: null,
};

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/annotations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function upsertPayload() {
  expect(mocks.upsertAnnotation).toHaveBeenCalledTimes(1);
  const [userId, entityType, entityId, payload] = mocks.upsertAnnotation.mock.calls[0];
  expect(userId).toBe('test-user-id');
  expect(entityType).toBe('MOVIE');
  expect(entityId).toBe(42);
  return payload as Record<string, unknown>;
}

describe('POST /api/annotations', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.getAnnotation.mockReset();
    mocks.getUserAnnotations.mockReset();
    mocks.upsertAnnotation.mockReset();

    mocks.auth.mockResolvedValue({ user: { id: 'test-user-id' } });
    mocks.upsertAnnotation.mockResolvedValue(savedAnnotation);
  });

  it('rating-only body does not null out absent fields', async () => {
    const response = await POST(
      makeRequest({ entityType: 'MOVIE', entityId: 42, personalRating: 4 }),
    );

    expect(response.status).toBe(200);
    const payload = upsertPayload();
    expect(payload.personalRating).toBe(4);
    // Absent fields must be untouched: absent key or undefined, never null.
    expect(payload.watchStatus).toBeUndefined();
    expect(payload.currentEpisode).toBeUndefined();
    expect(payload.totalEpisodes).toBeUndefined();
    expect(payload.notes).toBeUndefined();
    expect(payload.watchDate).toBeUndefined();
  });

  it('status-only body touches only watchStatus among optional fields', async () => {
    const response = await POST(
      makeRequest({ entityType: 'MOVIE', entityId: 42, watchStatus: 'WATCHED' }),
    );

    expect(response.status).toBe(200);
    const payload = upsertPayload();
    expect(payload.watchStatus).toBe('WATCHED');
    expect(payload.personalRating).toBeUndefined();
    expect(payload.currentEpisode).toBeUndefined();
    expect(payload.totalEpisodes).toBeUndefined();
    expect(payload.notes).toBeUndefined();
    expect(payload.watchDate).toBeUndefined();
  });

  it('GET returns 500 JSON when auth() throws', async () => {
    mocks.auth.mockRejectedValue(new Error('auth exploded'));

    const response = await GET(
      new Request('http://localhost/api/annotations?entityType=MOVIE&entityId=42'),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({error: 'Internal server error'});
    expect(mocks.getAnnotation).not.toHaveBeenCalled();
    expect(mocks.getUserAnnotations).not.toHaveBeenCalled();
  });

  it('POST returns 500 JSON when auth() throws', async () => {
    mocks.auth.mockRejectedValue(new Error('auth exploded'));

    const response = await POST(
      makeRequest({ entityType: 'MOVIE', entityId: 42, personalRating: 4 }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({error: 'Internal server error'});
    expect(mocks.upsertAnnotation).not.toHaveBeenCalled();
  });

  it('explicit personalRating null still clears the rating', async () => {
    const response = await POST(
      makeRequest({ entityType: 'MOVIE', entityId: 42, personalRating: null }),
    );

    expect(response.status).toBe(200);
    const payload = upsertPayload();
    expect('personalRating' in payload).toBe(true);
    expect(payload.personalRating).toBeNull();
  });
  it('explicit watchDate null clears the date in the payload', async () => {
    const response = await POST(
      makeRequest({ entityType: 'MOVIE', entityId: 42, watchDate: null }),
    );

    expect(response.status).toBe(200);
    const payload = upsertPayload();
    expect('watchDate' in payload).toBe(true);
    expect(payload.watchDate).toBeNull();
  });

  it('parses a valid ISO watchDate into a Date in the payload', async () => {
    const iso = '2026-01-15T00:00:00.000Z';
    const response = await POST(
      makeRequest({ entityType: 'MOVIE', entityId: 42, watchDate: iso }),
    );

    expect(response.status).toBe(200);
    const payload = upsertPayload();
    expect(payload.watchDate).toBeInstanceOf(Date);
    expect((payload.watchDate as Date).getTime()).toBe(Date.parse(iso));
  });
});
