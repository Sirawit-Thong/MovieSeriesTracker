import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    userAnnotation: { findMany: vi.fn() },
    movie: { findMany: vi.fn() },
    tvSeries: { findMany: vi.fn() },
  },
}));

vi.mock('@/lib/auth/config', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/db', () => ({
  prisma: mocks.prisma,
}));

function makeRequest() {
  return new Request('http://localhost/api/library/stats');
}

function makeAnnotation(
  entityType: 'MOVIE' | 'TV',
  entityId: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    entityType,
    entityId,
    watchStatus: 'WATCHED',
    personalRating: null,
    currentEpisode: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('GET /api/library/stats', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.prisma.userAnnotation.findMany.mockReset();
    mocks.prisma.movie.findMany.mockReset();
    mocks.prisma.tvSeries.findMany.mockReset();

    mocks.auth.mockResolvedValue({ user: { id: 'test-user-id' } });
    mocks.prisma.userAnnotation.findMany.mockResolvedValue([]);
    mocks.prisma.movie.findMany.mockResolvedValue([]);
    mocks.prisma.tvSeries.findMany.mockResolvedValue([]);
  });

  it('aggregates counts, mean rating, TV episodes, genres, and years from annotations only', async () => {
    mocks.prisma.userAnnotation.findMany.mockResolvedValue([
      makeAnnotation('MOVIE', 1, { watchStatus: 'WATCHED', personalRating: 5 }),
      makeAnnotation('MOVIE', 2, { watchStatus: 'WATCHING', personalRating: 3 }),
      makeAnnotation('TV', 10, { watchStatus: 'WATCHED', personalRating: null, currentEpisode: 7 }),
      makeAnnotation('TV', 11, { watchStatus: null, personalRating: 4, currentEpisode: null }),
      makeAnnotation('TV', 12, {
        watchStatus: 'WANT_TO_WATCH',
        personalRating: null,
        currentEpisode: 2,
      }),
    ]);
    mocks.prisma.movie.findMany.mockResolvedValue([
      {
        id: 1,
        releaseDate: '2020-06-01T00:00:00.000Z',
        genres: [
          { genreId: 18, genre: { id: 18, name: 'Drama' } },
          { genreId: 35, genre: { id: 35, name: 'Comedy' } },
        ],
      },
      {
        id: 2,
        releaseDate: null,
        genres: [{ genreId: 18, genre: { id: 18, name: 'Drama' } }],
      },
    ]);
    mocks.prisma.tvSeries.findMany.mockResolvedValue([
      {
        id: 10,
        firstAirDate: '2022-01-15',
        genres: [
          { genreId: 18, genre: { id: 18, name: 'Drama' } },
          { genreId: 10765, genre: { id: 10765, name: 'Action' } },
        ],
      },
      {
        id: 11,
        firstAirDate: '2020-03-01',
        genres: [{ genreId: 35, genre: { id: 35, name: 'Comedy' } }],
      },
      {
        id: 12,
        firstAirDate: null,
        genres: [{ genreId: 10765, genre: { id: 10765, name: 'Action' } }],
      },
    ]);

    const response = await GET(makeRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      total: 5,
      // Null-status annotation counts in total but under no byStatus key.
      byStatus: { WATCHED: 2, WATCHING: 1, WANT_TO_WATCH: 1, DROPPED: 0 },
      byType: { MOVIE: 2, TV: 3 },
      meanPersonalRating: 4,
      episodesWatched: 9,
      // Drama 3; Action and Comedy tie at 2 and break by name asc.
      genres: [
        { id: 18, name: 'Drama', count: 3 },
        { id: 10765, name: 'Action', count: 2 },
        { id: 35, name: 'Comedy', count: 2 },
      ],
      years: [2022, 2020],
    });
    const annotationArg = mocks.prisma.userAnnotation.findMany.mock.calls[0][0];
    expect(annotationArg.where).toEqual({ userId: 'test-user-id' });
    expect(annotationArg.select).toEqual({
      entityType: true,
      entityId: true,
      watchStatus: true,
      personalRating: true,
      currentEpisode: true,
      createdAt: true,
    });
  });

  it('returns null mean and zero episodes when no ratings or TV progress exist', async () => {
    mocks.prisma.userAnnotation.findMany.mockResolvedValue([
      makeAnnotation('MOVIE', 1, { watchStatus: 'DROPPED', personalRating: null }),
    ]);
    mocks.prisma.movie.findMany.mockResolvedValue([
      { id: 1, releaseDate: '2019-01-01T00:00:00.000Z', genres: [] },
    ]);

    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.meanPersonalRating).toBeNull();
    expect(body.episodesWatched).toBe(0);
    expect(body.genres).toEqual([]);
    expect(body.years).toEqual([2019]);
    // No TV ids: the TV batch query is skipped, mirroring the library route.
    expect(mocks.prisma.tvSeries.findMany).not.toHaveBeenCalled();
  });

  it('returns 401 without a session and never queries', async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await GET(makeRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
  });

  it('returns 500 JSON when auth() rejects', async () => {
    mocks.auth.mockRejectedValue(new Error('auth unavailable'));

    const response = await GET(makeRequest());

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Internal server error' });
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
  });
});
