import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    userAnnotation: { findMany: vi.fn() },
    watchlistItem: { findMany: vi.fn() },
    movie: { findMany: vi.fn() },
    tvSeries: { findMany: vi.fn() },
    movieProductionCountry: { findMany: vi.fn() },
    tvSeriesProductionCountry: { findMany: vi.fn() },
    translation: { findMany: vi.fn() },
  },
}));

vi.mock('@/lib/auth/config', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/db', () => ({
  prisma: mocks.prisma,
}));

function makeRequest(query = '') {
  return new Request(`http://localhost/api/library${query}`);
}

describe('GET /api/library', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.prisma.userAnnotation.findMany.mockReset();
    mocks.prisma.watchlistItem.findMany.mockReset();
    mocks.prisma.movie.findMany.mockReset();
    mocks.prisma.tvSeries.findMany.mockReset();
    mocks.prisma.movieProductionCountry.findMany.mockReset();
    mocks.prisma.tvSeriesProductionCountry.findMany.mockReset();
    mocks.prisma.translation.findMany.mockReset();

    mocks.auth.mockResolvedValue({ user: { id: 'test-user-id' } });
    mocks.prisma.userAnnotation.findMany.mockResolvedValue([]);
    mocks.prisma.watchlistItem.findMany.mockResolvedValue([]);
    mocks.prisma.movie.findMany.mockResolvedValue([]);
    mocks.prisma.tvSeries.findMany.mockResolvedValue([]);
    mocks.prisma.movieProductionCountry.findMany.mockResolvedValue([]);
    mocks.prisma.tvSeriesProductionCountry.findMany.mockResolvedValue([]);
    mocks.prisma.translation.findMany.mockResolvedValue([]);
  });

  it('rejects an invalid status with 400 before any prisma call', async () => {
    const response = await GET(makeRequest('?status=BOGUS'));

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toContain('status');
    expect(body.error).toContain('Must be one of');
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
  });

  it('rejects entityType=PERSON with 400 before any prisma call', async () => {
    const response = await GET(makeRequest('?entityType=PERSON'));

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toContain('entityType');
    expect(body.error).toContain('Must be one of');
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
  });

  it('rejects lowercase entityType=movie with 400', async () => {
    const response = await GET(makeRequest('?entityType=movie'));

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toContain('entityType');
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
  });

  it('returns 200 for a valid bare request', async () => {
    const response = await GET(makeRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([]);
  });

  it('returns 200 for valid entityType and status filters', async () => {
    const response = await GET(makeRequest('?entityType=MOVIE&status=WATCHED'));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([]);
  });

  it('returns 500 JSON when auth() rejects', async () => {
    mocks.auth.mockRejectedValue(new Error('auth unavailable'));

    const response = await GET(makeRequest());

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: 'Internal server error',
    });
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
  });
});
