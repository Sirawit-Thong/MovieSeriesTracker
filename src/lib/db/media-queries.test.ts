import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getPopularMovies, getPopularTvSeries } from './media-queries';

const mocks = vi.hoisted(() => ({
  movieFindMany: vi.fn(),
  tvFindMany: vi.fn(),
}));

vi.mock('../db', () => {
  const prisma = {
    movie: { findMany: mocks.movieFindMany },
    tvSeries: { findMany: mocks.tvFindMany },
  };
  return { default: prisma, prisma };
});

// The vote floors and exclusions are only observable in the WHERE / take /
// orderBy arguments handed to Prisma: scripted mock rows cannot show them,
// so asserting those boundary call arguments is asserting the outward
// query shape (boundary carve-out, not mock-call decoration).
const row = (tmdbId: number) => ({
  id: tmdbId,
  tmdbId,
  title: `Title ${tmdbId}`,
  name: `Title ${tmdbId}`,
  posterPath: null,
  voteAverage: 8,
  releaseDate: null,
});

const ids = (rows: Array<{ tmdbId: number }>) => rows.map((r) => r.tmdbId);

describe('getPopularMovies tiers', () => {
  beforeEach(() => {
    mocks.movieFindMany.mockReset();
    mocks.movieFindMany.mockResolvedValue([]);
    mocks.tvFindMany.mockReset();
    mocks.tvFindMany.mockResolvedValue([]);
  });

  it('fills from tier 1 in one call with strict floors, exclusions, voteCount order, rows as-is', async () => {
    const rows = [row(101), row(102), row(103)];
    mocks.movieFindMany.mockResolvedValueOnce(rows);

    const result = await getPopularMovies(3, [999]);

    expect(mocks.movieFindMany).toHaveBeenCalledTimes(1);
    const arg = mocks.movieFindMany.mock.calls[0][0];
    expect(arg.where).toEqual({
      tmdbId: { notIn: [999] },
      voteAverage: { gte: 7 },
      voteCount: { gte: 500 },
    });
    expect(arg.orderBy).toEqual([{ voteCount: 'desc' }, { popularity: 'desc' }]);
    expect(arg.take).toBe(3);
    expect(ids(result)).toEqual([101, 102, 103]);
    expect(result[0]).toBe(rows[0]);
    expect(result[2]).toBe(rows[2]);
  });

  it('escalates to tier 2 with relaxed floors, remainder take, and accumulated exclusions', async () => {
    mocks.movieFindMany
      .mockResolvedValueOnce([row(101)])
      .mockResolvedValueOnce([row(102), row(103)]);

    const result = await getPopularMovies(3, [999]);

    expect(mocks.movieFindMany).toHaveBeenCalledTimes(2);
    const t1 = mocks.movieFindMany.mock.calls[0][0];
    expect(t1.take).toBe(3);
    const t2 = mocks.movieFindMany.mock.calls[1][0];
    expect(t2.where).toEqual({
      tmdbId: { notIn: [999, 101] },
      voteAverage: { gte: 6 },
      voteCount: { gte: 100 },
    });
    expect(t2.orderBy).toEqual([{ voteCount: 'desc' }, { popularity: 'desc' }]);
    expect(t2.take).toBe(2);
    expect(ids(result)).toEqual([101, 102, 103]);
  });

  it('falls through to tier 3 with no vote floors and only the accumulated exclusion', async () => {
    mocks.movieFindMany
      .mockResolvedValueOnce([row(101)])
      .mockResolvedValueOnce([row(102)])
      .mockResolvedValueOnce([row(103)]);

    const result = await getPopularMovies(3, [999]);

    expect(mocks.movieFindMany).toHaveBeenCalledTimes(3);
    const t3 = mocks.movieFindMany.mock.calls[2][0];
    expect(t3.where).toEqual({ tmdbId: { notIn: [999, 101, 102] } });
    expect(t3.where).not.toHaveProperty('voteAverage');
    expect(t3.where).not.toHaveProperty('voteCount');
    expect(t3.orderBy).toEqual({ popularity: 'desc' });
    expect(t3.take).toBe(1);
    expect(ids(result)).toEqual([101, 102, 103]);
  });

  it('defaults the exclusion list to a present empty notIn when none is passed', async () => {
    mocks.movieFindMany.mockResolvedValueOnce([row(101), row(102)]);

    const result = await getPopularMovies(2);

    expect(mocks.movieFindMany).toHaveBeenCalledTimes(1);
    const arg = mocks.movieFindMany.mock.calls[0][0];
    expect(arg.where.tmdbId).toEqual({ notIn: [] });
    expect(ids(result)).toEqual([101, 102]);
  });

  it('escalates the tvSeries twin from tier 1 partial to a tier 2 remainder take', async () => {
    mocks.tvFindMany.mockResolvedValueOnce([row(201)]).mockResolvedValueOnce([row(202), row(203)]);

    const result = await getPopularTvSeries(3, [888]);

    expect(mocks.tvFindMany).toHaveBeenCalledTimes(2);
    expect(mocks.movieFindMany).not.toHaveBeenCalled();
    const t1 = mocks.tvFindMany.mock.calls[0][0];
    expect(t1.where).toEqual({
      tmdbId: { notIn: [888] },
      voteAverage: { gte: 7 },
      voteCount: { gte: 500 },
    });
    expect(t1.orderBy).toEqual([{ voteCount: 'desc' }, { popularity: 'desc' }]);
    expect(t1.take).toBe(3);
    const t2 = mocks.tvFindMany.mock.calls[1][0];
    expect(t2.where).toEqual({
      tmdbId: { notIn: [888, 201] },
      voteAverage: { gte: 6 },
      voteCount: { gte: 100 },
    });
    expect(t2.take).toBe(2);
    expect(ids(result)).toEqual([201, 202, 203]);
  });
});
