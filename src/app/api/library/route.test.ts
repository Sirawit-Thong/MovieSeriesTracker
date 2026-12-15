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

function makeMovie(
  id: number,
  title: string,
  productionCountries: Array<{ iso31661: string }> = [],
  extra: {
    genres?: Array<{ genreId: number }>;
    voteAverage?: number | null;
    releaseDate?: string | null;
  } = {},
) {
  return {
    id,
    title,
    posterPath: null,
    backdropPath: null,
    voteAverage: extra.voteAverage ?? null,
    overview: null,
    releaseDate: extra.releaseDate ?? null,
    runtime: null,
    tmdbId: id,
    productionCountries,
    genres: extra.genres ?? [],
  };
}

function makeTvSeries(
  id: number,
  name: string,
  productionCountries: Array<{ iso31661: string }> = [],
  extra: {
    genres?: Array<{ genreId: number }>;
    voteAverage?: number | null;
    firstAirDate?: string | null;
  } = {},
) {
  return {
    id,
    name,
    posterPath: null,
    backdropPath: null,
    voteAverage: extra.voteAverage ?? null,
    overview: null,
    firstAirDate: extra.firstAirDate ?? null,
    numberOfSeasons: null,
    numberOfEpisodes: null,
    tmdbId: id,
    productionCountries,
    genres: extra.genres ?? [],
  };
}

function makeWatchlistItem(
  entityType: 'MOVIE' | 'TV',
  entityId: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    id: entityId,
    entityType,
    entityId,
    createdAt: '2026-01-01T00:00:00.000Z',
    watchlist: { name: 'My List' },
    ...overrides,
  };
}

type AnnotationFixture = ReturnType<typeof makeAnnotation>;
type MovieFixture = ReturnType<typeof makeMovie>;
type TvFixture = ReturnType<typeof makeTvSeries>;
type WatchlistFixture = ReturnType<typeof makeWatchlistItem>;

// userAnnotation.findMany is called twice per request: first for the
// annotations themselves, then with a `select` for all annotation keys.
function setupLibraryFixtures(
  annotations: AnnotationFixture[],
  movies: MovieFixture[],
  tvSeries: TvFixture[],
  translations: unknown[] = [],
  options: {
    watchlistItems?: WatchlistFixture[];
    selectAnnotations?: AnnotationFixture[];
    annotationsByStatus?: Record<string, AnnotationFixture[]>;
  } = {},
) {
  mocks.prisma.userAnnotation.findMany.mockImplementation(
    async (args?: { select?: unknown; where?: { watchStatus?: string } }) => {
      if (args?.select) {
        const source = options.selectAnnotations ?? annotations;
        return source.map((a) => ({
          entityType: a.entityType,
          entityId: a.entityId,
        }));
      }
      const status = args?.where?.watchStatus;
      if (status && options.annotationsByStatus && status in options.annotationsByStatus) {
        return options.annotationsByStatus[status];
      }
      return annotations;
    },
  );
  mocks.prisma.watchlistItem.findMany.mockResolvedValue(options.watchlistItems ?? []);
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

  it('filters by country in JS before totalling, without production-country re-queries', async () => {
    setupLibraryFixtures(
      [
        makeAnnotation('MOVIE', 1),
        makeAnnotation('MOVIE', 2),
        makeAnnotation('MOVIE', 3),
        makeAnnotation('TV', 10),
        makeAnnotation('TV', 11),
      ],
      [
        makeMovie(1, 'Thai Movie', [{ iso31661: 'TH' }]),
        makeMovie(2, 'US Movie', [{ iso31661: 'US' }]),
        makeMovie(3, 'No Country Movie', []),
      ],
      [makeTvSeries(10, 'JP Series', [{ iso31661: 'JP' }]), makeTvSeries(11, 'Thai Series', [{ iso31661: 'TH' }])],
    );

    const response = await GET(makeRequest('?country=TH'));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(2);
    expect(
      body.items.map((i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`).sort(),
    ).toEqual(['MOVIE:1', 'TV:11']);
    expect(mocks.prisma.movieProductionCountry.findMany).not.toHaveBeenCalled();
    expect(mocks.prisma.tvSeriesProductionCountry.findMany).not.toHaveBeenCalled();
  });

  it('skips the dedupe annotations query without a status filter but runs it with one', async () => {
    setupLibraryFixtures([makeAnnotation('MOVIE', 1)], [makeMovie(1, 'Alpha')], []);

    const noStatus = await GET(makeRequest());
    expect(noStatus.status).toBe(200);
    await noStatus.json();
    expect(mocks.prisma.userAnnotation.findMany).toHaveBeenCalledTimes(1);

    mocks.prisma.userAnnotation.findMany.mockClear();
    const withStatus = await GET(makeRequest('?status=WATCHED'));
    expect(withStatus.status).toBe(200);
    await withStatus.json();
    expect(mocks.prisma.userAnnotation.findMany).toHaveBeenCalledTimes(2);
  });

  it('skips the watchlist query under a non-WANT_TO_WATCH status but runs it for WANT_TO_WATCH', async () => {
    setupLibraryFixtures([makeAnnotation('MOVIE', 1)], [makeMovie(1, 'Alpha')], []);

    const watched = await GET(makeRequest('?status=WATCHED'));
    expect(watched.status).toBe(200);
    await watched.json();
    expect(mocks.prisma.watchlistItem.findMany).not.toHaveBeenCalled();

    mocks.prisma.watchlistItem.findMany.mockClear();
    const wantToWatch = await GET(makeRequest('?status=WANT_TO_WATCH'));
    expect(wantToWatch.status).toBe(200);
    await wantToWatch.json();
    expect(mocks.prisma.watchlistItem.findMany).toHaveBeenCalledTimes(1);
  });

  it('resolves th localized titles with en fallback via lean locale-filtered translation selects', async () => {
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
          data: JSON.stringify({ name: 'AlphaTH' }),
        },
        {
          entityType: 'movie',
          entityId: 2,
          iso6391: 'en',
          iso31661: 'US',
          data: JSON.stringify({ name: 'BetaEN' }),
        },
      ],
    );

    const response = await GET(makeRequest('?sortBy=title&locale=th'));

    expect(response.status).toBe(200);
    const body = await response.json();
    const byEntityId = new Map(body.items.map((i: { entityId: number; localizedTitle: string }) => [i.entityId, i.localizedTitle]));
    expect(byEntityId.get(1)).toBe('AlphaTH');
    expect(byEntityId.get(2)).toBe('BetaEN');
    // Boundary-observable trim: locale+'en' filter and only needed columns.
    const translationCalls = mocks.prisma.translation.findMany.mock.calls.map((c) => c[0]);
    expect(translationCalls.length).toBeGreaterThan(0);
    for (const arg of translationCalls) {
      expect(arg.where.iso6391).toEqual({ in: expect.arrayContaining(['th', 'en']) });
      expect(Object.keys(arg.select ?? {}).sort()).toEqual(['data', 'entityId', 'iso6391']);
    }
  });

  it('does not select backdropPath or runtime for movies or TV, but keeps overview', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('TV', 2)],
      [makeMovie(1, 'Alpha')],
      [makeTvSeries(2, 'Beta Series')],
    );

    const response = await GET(makeRequest());
    expect(response.status).toBe(200);
    await response.json();

    const movieArg = mocks.prisma.movie.findMany.mock.calls[0][0];
    const tvArg = mocks.prisma.tvSeries.findMany.mock.calls[0][0];
    expect(movieArg.select).not.toHaveProperty('backdropPath');
    expect(movieArg.select).not.toHaveProperty('runtime');
    expect(movieArg.select.overview).toBe(true);
    expect(movieArg.select.productionCountries).toEqual({ select: { iso31661: true } });
    expect(movieArg.select.genres).toEqual({ select: { genreId: true } });
    expect(tvArg.select).not.toHaveProperty('backdropPath');
    expect(tvArg.select).not.toHaveProperty('runtime');
    expect(tvArg.select.overview).toBe(true);
    expect(tvArg.select.productionCountries).toEqual({ select: { iso31661: true } });
    expect(tvArg.select.genres).toEqual({ select: { genreId: true } });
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
  it('gates synthetic watchlist items by status: excluded under WATCHED, included under WANT_TO_WATCH and bare', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1)],
      [makeMovie(1, 'Annotated'), makeMovie(9, 'Watchlist Only')],
      [],
      [],
      {
        watchlistItems: [makeWatchlistItem('MOVIE', 9)],
        annotationsByStatus: {
          WATCHED: [makeAnnotation('MOVIE', 1)],
          WANT_TO_WATCH: [],
        },
      },
    );

    const watched = await GET(makeRequest('?status=WATCHED'));
    expect(watched.status).toBe(200);
    const watchedBody = await watched.json();
    expect(watchedBody.total).toBe(1);
    expect(
      watchedBody.items.map(
        (i: { entityType: string; entityId: number; source: string }) =>
          `${i.entityType}:${i.entityId}:${i.source}`,
      ),
    ).toEqual(['MOVIE:1:annotation']);

    const want = await GET(makeRequest('?status=WANT_TO_WATCH'));
    expect(want.status).toBe(200);
    const wantBody = await want.json();
    expect(wantBody.total).toBe(1);
    expect(
      wantBody.items.map(
        (i: { entityType: string; entityId: number; source: string }) =>
          `${i.entityType}:${i.entityId}:${i.source}`,
      ),
    ).toEqual(['MOVIE:9:watchlist']);

    const bare = await GET(makeRequest());
    expect(bare.status).toBe(200);
    const bareBody = await bare.json();
    expect(bareBody.total).toBe(2);
    expect(
      bareBody.items
        .map(
          (i: { entityType: string; entityId: number; source: string }) =>
            `${i.entityType}:${i.entityId}:${i.source}`,
        )
        .sort(),
    ).toEqual(['MOVIE:1:annotation', 'MOVIE:9:watchlist']);
  });

  it('dedupes watchlist items against annotations under ANY status, not only the filtered status', async () => {
    setupLibraryFixtures([], [makeMovie(9, 'Nine')], [], [], {
      selectAnnotations: [makeAnnotation('MOVIE', 9, { watchStatus: 'WATCHED' })],
      watchlistItems: [makeWatchlistItem('MOVIE', 9)],
    });

    const response = await GET(makeRequest('?status=WANT_TO_WATCH'));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(0);
    expect(body.items).toEqual([]);
  });

  it('keeps only the first synthetic item when an entity is in multiple watchlists', async () => {
    setupLibraryFixtures([], [makeMovie(9, 'Nine')], [], [], {
      watchlistItems: [
        makeWatchlistItem('MOVIE', 9, { id: 91, watchlist: { name: 'First List' } }),
        makeWatchlistItem('MOVIE', 9, { id: 92, watchlist: { name: 'Second List' } }),
      ],
    });

    const response = await GET(makeRequest());

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(1);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].source).toBe('watchlist');
    expect(body.items[0].watchlistName).toBe('First List');
    expect(body.items[0].id).toBe(-91);
    expect(body.items[0].entityId).toBe(9);
  });

  it('applies the country filter before totalling, including synthetic watchlist items', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('MOVIE', 2)],
      [
        makeMovie(1, 'Thai Annotated', [{ iso31661: 'TH' }]),
        makeMovie(2, 'JP Annotated', [{ iso31661: 'JP' }]),
        makeMovie(9, 'Thai Watchlist', [{ iso31661: 'TH' }]),
        makeMovie(8, 'JP Watchlist', [{ iso31661: 'JP' }]),
      ],
      [],
      [],
      {
        watchlistItems: [makeWatchlistItem('MOVIE', 9), makeWatchlistItem('MOVIE', 8)],
      },
    );

    const response = await GET(makeRequest('?country=TH'));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.total).toBe(2);
    expect(
      body.items
        .map((i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`)
        .sort(),
    ).toEqual(['MOVIE:1', 'MOVIE:9']);
  });

  it('filters by genre with OR within the facet before totalling', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('TV', 10)],
      [makeMovie(1, 'Drama Comedy', [], { genres: [{ genreId: 18 }, { genreId: 35 }] })],
      [makeTvSeries(10, 'Drama Series', [], { genres: [{ genreId: 18 }] })],
    );

    const onlyComedy = await (await GET(makeRequest('?genre=35'))).json();
    expect(onlyComedy.total).toBe(1);
    expect(
      onlyComedy.items.map((i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`),
    ).toEqual(['MOVIE:1']);

    const either = await (await GET(makeRequest('?genre=18&genre=35'))).json();
    expect(either.total).toBe(2);
  });

  it('combines country and genre filters with AND semantics', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('MOVIE', 2), makeAnnotation('TV', 10)],
      [
        makeMovie(1, 'Thai Drama', [{ iso31661: 'TH' }], { genres: [{ genreId: 18 }] }),
        makeMovie(2, 'Thai Comedy', [{ iso31661: 'TH' }], { genres: [{ genreId: 35 }] }),
      ],
      [makeTvSeries(10, 'JP Drama Series', [{ iso31661: 'JP' }], { genres: [{ genreId: 18 }] })],
    );

    const body = await (await GET(makeRequest('?country=TH&genre=18'))).json();
    expect(body.total).toBe(1);
    expect(
      body.items.map((i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`),
    ).toEqual(['MOVIE:1']);
  });

  it('filters by exact release year across movie and TV dates', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('MOVIE', 2), makeAnnotation('TV', 10)],
      [
        makeMovie(1, 'Twenty Twenty Movie', [], { releaseDate: '2020-06-01T00:00:00.000Z' }),
        makeMovie(2, 'Twenty Twenty One Movie', [], { releaseDate: '2021-06-01T00:00:00.000Z' }),
      ],
      [makeTvSeries(10, 'Twenty Twenty Series', [], { firstAirDate: '2020-01-15' })],
    );

    const body = await (await GET(makeRequest('?year=2020'))).json();
    expect(body.total).toBe(2);
    expect(
      body.items
        .map((i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`)
        .sort(),
    ).toEqual(['MOVIE:1', 'TV:10']);
  });

  it('filters by minPersonalRating, excluding nulls and including the boundary', async () => {
    setupLibraryFixtures(
      [
        makeAnnotation('MOVIE', 1, { personalRating: 5 }),
        makeAnnotation('MOVIE', 2, { personalRating: 3 }),
        makeAnnotation('MOVIE', 3, { personalRating: null }),
      ],
      [makeMovie(1, 'Five'), makeMovie(2, 'Three'), makeMovie(3, 'Unrated')],
      [],
    );

    const body = await (await GET(makeRequest('?minPersonalRating=3'))).json();
    expect(body.total).toBe(2);
    expect(body.items.map((i: { entityId: number }) => i.entityId).sort()).toEqual([1, 2]);
  });

  it('filters by minTmdbRating, excluding nulls and including the boundary', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('TV', 10), makeAnnotation('MOVIE', 2)],
      [
        makeMovie(1, 'High', [], { voteAverage: 7.5 }),
        makeMovie(2, 'Unrated Movie', [], { voteAverage: null }),
      ],
      [makeTvSeries(10, 'Mid Series', [], { voteAverage: 6 })],
    );

    const boundary = await (await GET(makeRequest('?minTmdbRating=7.5'))).json();
    expect(boundary.total).toBe(1);
    expect(boundary.items[0].entityId).toBe(1);

    const lower = await (await GET(makeRequest('?minTmdbRating=6'))).json();
    expect(lower.total).toBe(2);
  });

  it('rejects invalid genre/year/minPersonalRating/minTmdbRating with 400 before any prisma call', async () => {
    const badQueries = [
      '?genre=abc',
      '?genre=18.5',
      '?year=1799',
      '?year=2101',
      '?year=abc',
      '?year=2020.5',
      '?minPersonalRating=0',
      '?minPersonalRating=6',
      '?minPersonalRating=2.5',
      '?minPersonalRating=abc',
      '?minTmdbRating=-1',
      '?minTmdbRating=10.5',
      '?minTmdbRating=abc',
    ];
    for (const query of badQueries) {
      mocks.prisma.userAnnotation.findMany.mockClear();
      const response = await GET(makeRequest(query));
      expect(response.status, query).toBe(400);
      expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
    }
  });

  it('sorts by releaseDate desc with nulls last and disjoint pages', async () => {
    setupLibraryFixtures(
      [makeAnnotation('MOVIE', 1), makeAnnotation('TV', 2), makeAnnotation('MOVIE', 3)],
      [
        makeMovie(1, 'New Movie', [], { releaseDate: '2024-01-01T00:00:00.000Z' }),
        makeMovie(3, 'Undated Movie', [], { releaseDate: null }),
      ],
      [makeTvSeries(2, 'Older Series', [], { firstAirDate: '2023-01-01' })],
    );

    const page0 = await (await GET(makeRequest('?sortBy=releaseDate&limit=1&offset=0'))).json();
    const page1 = await (await GET(makeRequest('?sortBy=releaseDate&limit=1&offset=1'))).json();
    const page2 = await (await GET(makeRequest('?sortBy=releaseDate&limit=1&offset=2'))).json();

    expect(page0.total).toBe(3);
    expect(page0.items[0].entityId).toBe(1);
    expect(page1.items[0].entityType).toBe('TV');
    expect(page1.items[0].entityId).toBe(2);
    expect(page2.items[0].entityId).toBe(3);
    const seen = [...page0.items, ...page1.items, ...page2.items].map(
      (i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`,
    );
    expect(new Set(seen).size).toBe(3);
  });

  it('sorts by addedAt (createdAt) desc with disjoint pages', async () => {
    setupLibraryFixtures(
      [
        makeAnnotation('MOVIE', 1, {
          createdAt: '2026-01-03T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        }),
        makeAnnotation('MOVIE', 2, {
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-03T00:00:00.000Z',
        }),
        makeAnnotation('TV', 3, {
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        }),
      ],
      [makeMovie(1, 'First Added'), makeMovie(2, 'Second Added')],
      [makeTvSeries(3, 'Third Added')],
    );

    const page0 = await (await GET(makeRequest('?sortBy=addedAt&limit=1&offset=0'))).json();
    const page1 = await (await GET(makeRequest('?sortBy=addedAt&limit=1&offset=1'))).json();
    const page2 = await (await GET(makeRequest('?sortBy=addedAt&limit=1&offset=2'))).json();

    expect(page0.items[0].entityId).toBe(1);
    expect(page0.items[0].createdAt).toBe('2026-01-03T00:00:00.000Z');
    expect(page1.items[0].entityId).toBe(2);
    expect(page2.items[0].entityType).toBe('TV');
    expect(page2.items[0].entityId).toBe(3);
    const seen = [...page0.items, ...page1.items, ...page2.items].map(
      (i: { entityType: string; entityId: number }) => `${i.entityType}:${i.entityId}`,
    );
    expect(new Set(seen).size).toBe(3);
  });

  it('returns 401 when auth resolves null and never queries annotations', async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await GET(makeRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
    expect(mocks.prisma.userAnnotation.findMany).not.toHaveBeenCalled();
    expect(mocks.prisma.watchlistItem.findMany).not.toHaveBeenCalled();
  });
});
