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

function makeAnnotation(
  entityType: 'MOVIE' | 'TV',
  entityId: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    id: entityId,
    userId: 'test-user-id',
    entityType,
    entityId,
    watchStatus: 'WATCHED',
    personalRating: null,
    currentEpisode: null,
    totalEpisodes: null,
    notes: null,
    watchDate: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeMovie(id: number, title: string) {
  return {
    id,
    title,
    posterPath: null,
    backdropPath: null,
    voteAverage: null,
    overview: null,
    releaseDate: null,
    runtime: null,
    tmdbId: id,
    productionCountries: [],
  };
}

function makeTvSeries(id: number, name: string) {
  return {
    id,
    name,
    posterPath: null,
    backdropPath: null,
    voteAverage: null,
    overview: null,
    firstAirDate: null,
    numberOfSeasons: null,
    numberOfEpisodes: null,
    tmdbId: id,
    productionCountries: [],
  };
}

type AnnotationFixture = ReturnType<typeof makeAnnotation>;
type MovieFixture = ReturnType<typeof makeMovie>;
type TvFixture = ReturnType<typeof makeTvSeries>;

// userAnnotation.findMany is called twice per request: first for the
// annotations themselves, then with a `select` for all annotation keys.
function setupLibraryFixtures(
  annotations: AnnotationFixture[],
  movies: MovieFixture[],
  tvSeries: TvFixture[],
  translations: unknown[] = [],
) {
  mocks.prisma.userAnnotation.findMany.mockImplementation(async (args?: { select?: unknown }) => {
    if (args?.select) {
      return annotations.map((a) => ({
        entityType: a.entityType,
        entityId: a.entityId,
      }));
    }
    return annotations;
  });
  mocks.prisma.movie.findMany.mockResolvedValue(movies);
  mocks.prisma.tvSeries.findMany.mockResolvedValue(tvSeries);
  mocks.prisma.translation.findMany.mockResolvedValue(translations);
}

function threeMovieFixtures() {
  const annotations = [
    makeAnnotation('MOVIE', 1, { updatedAt: '2026-01-03T00:00:00.000Z' }),
    makeAnnotation('MOVIE', 2, { updatedAt: '2026-01-02T00:00:00.000Z' }),
    makeAnnotation('MOVIE', 3, { updatedAt: '2026-01-01T00:00:00.000Z' }),
  ];
  const movies = [makeMovie(1, 'Gamma'), makeMovie(2, 'Beta'), makeMovie(3, 'Alpha')];
  return { annotations, movies };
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
    await expect(response.json()).resolves.toEqual({
      items: [],
      total: 0,
      limit: 100,
      offset: 0,
    });
  });

  it('returns 200 for valid entityType and status filters', async () => {
    const response = await GET(makeRequest('?entityType=MOVIE&status=WATCHED'));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [],
      total: 0,
      limit: 100,
      offset: 0,
    });
  });

  it('returns total and slices the page by limit/offset', async () => {
    const { annotations, movies } = threeMovieFixtures();
    setupLibraryFixtures(annotations, movies, []);

    const firstPage = await GET(makeRequest('?limit=2&offset=0'));
    expect(firstPage.status).toBe(200);
    const firstBody = await firstPage.json();
    expect(firstBody.total).toBe(3);
    expect(firstBody.limit).toBe(2);
    expect(firstBody.offset).toBe(0);
    expect(firstBody.items.map((i: { entityId: number }) => i.entityId)).toEqual([1, 2]);

    const secondPage = await GET(makeRequest('?limit=2&offset=2'));
    const secondBody = await secondPage.json();
    expect(secondBody.total).toBe(3);
    expect(secondBody.limit).toBe(2);
    expect(secondBody.offset).toBe(2);
    expect(secondBody.items.map((i: { entityId: number }) => i.entityId)).toEqual([3]);

    const pastEnd = await GET(makeRequest('?limit=2&offset=99'));
    const pastEndBody = await pastEnd.json();
    expect(pastEndBody.items).toEqual([]);
    expect(pastEndBody.total).toBe(3);
    expect(pastEndBody.offset).toBe(99);
  });

  it('counts only search matches in total', async () => {
    const { annotations, movies } = threeMovieFixtures();
    setupLibraryFixtures(annotations, movies, []);

    const response = await GET(makeRequest('?search=Alpha'));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(1);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].movie.title).toBe('Alpha');
  });

  it.each([
    ['-5', 0],
    ['abc', 0],
    ['1.9', 1],
  ])('clamps offset=%s to %s', async (offsetParam, expectedOffset) => {
    const { annotations, movies } = threeMovieFixtures();
    setupLibraryFixtures(annotations, movies, []);

    const response = await GET(makeRequest(`?offset=${offsetParam}`));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.offset).toBe(expectedOffset);
  });

  it('sorts by displayed title, not entityId, and drops the DB entityId orderBy', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('MOVIE', 2)],
      [makeMovie(1, 'Beta'), makeMovie(2, 'Alpha')],
      [],
    );

    const response = await GET(makeRequest('?sortBy=title&locale=en'));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items.map((i: { movie: { title: string } }) => i.movie.title)).toEqual([
      'Alpha',
      'Beta',
    ]);
    const firstCallArg = mocks.prisma.userAnnotation.findMany.mock.calls[0][0];
    expect(firstCallArg.orderBy).toEqual({ updatedAt: 'desc' });
  });

  it('preferentially sorts by the localized title in th', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('MOVIE', 2)],
      [makeMovie(1, 'Zebra'), makeMovie(2, 'Middle')],
      [],
      [
        {
          entityType: 'movie',
          entityId: 1,
          iso6391: 'th',
          iso31661: 'TH',
          data: JSON.stringify({ name: 'Alpha' }),
        },
      ],
    );

    const response = await GET(makeRequest('?sortBy=title&locale=th'));

    expect(response.status).toBe(200);
    const body = await response.json();
    // English order would be Middle, Zebra; the th display name Alpha wins.
    expect(body.items.map((i: { entityId: number }) => i.entityId)).toEqual([1, 2]);
    expect(body.items[0].localizedTitle).toBe('Alpha');
  });

  it('uses numeric collation so Title 2 sorts before Title 10', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('MOVIE', 2)],
      [makeMovie(1, 'Title 10'), makeMovie(2, 'Title 2')],
      [],
    );

    const response = await GET(makeRequest('?sortBy=title&locale=en'));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.items.map((i: { movie: { title: string } }) => i.movie.title)).toEqual([
      'Title 2',
      'Title 10',
    ]);
  });

  it('breaks equal-title ties by entityType then entityId across pages', async () => {
    const annotations = [makeAnnotation('TV', 1), makeAnnotation('MOVIE', 2)];
    setupLibraryFixtures(
      annotations,
      [makeMovie(2, 'Same Title')],
      [makeTvSeries(1, 'Same Title')],
    );

    const page0 = await (await GET(makeRequest('?sortBy=title&limit=1&offset=0'))).json();
    const page1 = await (await GET(makeRequest('?sortBy=title&limit=1&offset=1'))).json();

    expect(page0.total).toBe(2);
    expect(page1.total).toBe(2);
    // MOVIE < TV, so the movie wins the tie despite its larger entityId.
    expect(page0.items[0].entityType).toBe('MOVIE');
    expect(page0.items[0].entityId).toBe(2);
    expect(page1.items[0].entityType).toBe('TV');
    expect(page1.items[0].entityId).toBe(1);
  });

  it('breaks both-null rating ties by entityType then entityId across pages', async () => {
    const annotations = [
      makeAnnotation('TV', 1, { personalRating: null }),
      makeAnnotation('MOVIE', 2, { personalRating: null }),
    ];
    setupLibraryFixtures(annotations, [makeMovie(2, 'A Movie')], [makeTvSeries(1, 'A Series')]);

    const page0 = await (await GET(makeRequest('?sortBy=rating&limit=1&offset=0'))).json();
    const page1 = await (await GET(makeRequest('?sortBy=rating&limit=1&offset=1'))).json();

    expect(page0.total).toBe(2);
    expect(page1.total).toBe(2);
    expect(page0.items[0].entityType).toBe('MOVIE');
    expect(page0.items[0].entityId).toBe(2);
    expect(page1.items[0].entityType).toBe('TV');
    expect(page1.items[0].entityId).toBe(1);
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
