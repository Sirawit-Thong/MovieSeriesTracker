import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getPopularMovies,
  getPopularTvSeries,
  getMoviesList,
  getTvSeriesList,
  parseListSort,
  parseListYear,
  parseListMinRating,
} from './media-queries';

const mocks = vi.hoisted(() => ({
  movieFindMany: vi.fn(),
  tvFindMany: vi.fn(),
  movieCount: vi.fn(),
  tvCount: vi.fn(),
}));

vi.mock('../db', () => {
  const prisma = {
    movie: { findMany: mocks.movieFindMany, count: mocks.movieCount },
    tvSeries: { findMany: mocks.tvFindMany, count: mocks.tvCount },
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
    expect(arg.orderBy).toEqual([{ voteCount: 'desc' }, { popularity: { sort: 'desc', nulls: 'last' } }, { tmdbId: 'asc' }]);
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
    expect(t2.orderBy).toEqual([{ voteCount: 'desc' }, { popularity: { sort: 'desc', nulls: 'last' } }, { tmdbId: 'asc' }]);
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
    expect(t3.orderBy).toEqual([{ popularity: { sort: 'desc', nulls: 'last' } }, { tmdbId: 'asc' }]);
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
    expect(t1.orderBy).toEqual([{ voteCount: 'desc' }, { popularity: { sort: 'desc', nulls: 'last' } }, { tmdbId: 'asc' }]);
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

describe('listing query sort/filter options', () => {
  beforeEach(() => {
    mocks.movieFindMany.mockReset();
    mocks.tvFindMany.mockReset();
    mocks.movieCount.mockReset();
    mocks.tvCount.mockReset();
    mocks.movieFindMany.mockResolvedValue([]);
    mocks.tvFindMany.mockResolvedValue([]);
    mocks.movieCount.mockResolvedValue(0);
    mocks.tvCount.mockResolvedValue(0);
  });

  it('maps movie rating sort with nulls-last and tmdbId tiebreak plus year/minRating filters', async () => {
    await getMoviesList(24, 0, undefined, undefined, undefined, {
      sort: 'rating',
      year: 2020,
      minRating: 7,
    });

    const arg = mocks.movieFindMany.mock.calls[0][0];
    expect(arg.orderBy).toEqual([
      { voteAverage: { sort: 'desc', nulls: 'last' } },
      { tmdbId: 'asc' },
    ]);
    expect(arg.where.AND).toEqual(
      expect.arrayContaining([
        { voteAverage: { gte: 7 } },
        {
          releaseDate: {
            gte: new Date('2020-01-01T00:00:00.000Z'),
            lt: new Date('2021-01-01T00:00:00.000Z'),
          },
        },
      ]),
    );
    expect(mocks.movieCount).toHaveBeenCalledWith({ where: arg.where });
  });

  it('maps tv year sort onto firstAirDate string range with tmdbId tiebreak', async () => {
    await getTvSeriesList(24, 0, undefined, undefined, { sort: 'year', year: 2021 });

    const arg = mocks.tvFindMany.mock.calls[0][0];
    expect(arg.orderBy).toEqual([
      { firstAirDate: { sort: 'desc', nulls: 'last' } },
      { tmdbId: 'asc' },
    ]);
    expect(arg.where.AND).toEqual(
      expect.arrayContaining([
        { firstAirDate: { gte: '2021-01-01', lt: '2022-01-01' } },
      ]),
    );
  });

  it('defaults to popularity desc with tmdbId tiebreak and title asc when requested', async () => {
    await getMoviesList(24, 0);
    expect(mocks.movieFindMany.mock.calls[0][0].orderBy).toEqual([
      { popularity: { sort: 'desc', nulls: 'last' } },
      { tmdbId: 'asc' },
    ]);

    mocks.movieFindMany.mockClear();
    await getTvSeriesList(24, 0, undefined, undefined, { sort: 'title' });
    expect(mocks.tvFindMany.mock.calls[0][0].orderBy).toEqual([
      { name: 'asc' },
      { tmdbId: 'asc' },
    ]);
  });

  it('sanitizes invalid sort/year/minRating params to safe defaults', () => {
    expect(parseListSort('bogus')).toBe('popularity');
    expect(parseListSort('rating')).toBe('rating');
    expect(parseListSort(null)).toBe('popularity');
    expect(parseListYear('2020')).toBe(2020);
    expect(parseListYear('1799')).toBeUndefined();
    expect(parseListYear('abc')).toBeUndefined();
    expect(parseListYear(null)).toBeUndefined();
    expect(parseListMinRating('7.5')).toBe(7.5);
    expect(parseListMinRating('11')).toBeUndefined();
    expect(parseListMinRating('-1')).toBeUndefined();
    expect(parseListMinRating('abc')).toBeUndefined();
  });
});
