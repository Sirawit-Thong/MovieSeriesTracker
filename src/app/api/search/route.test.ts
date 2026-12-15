import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  searchAll: vi.fn(),
  searchMulti: vi.fn(),
  annotationFindMany: vi.fn(),
  movieFindMany: vi.fn(),
  tvFindMany: vi.fn(),
}));

vi.mock('@/lib/auth/config', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/db/search', () => ({
  searchAll: mocks.searchAll,
}));

vi.mock('@/lib/tmdb/client', () => ({
  TmdbClient: class {
    searchMulti = mocks.searchMulti;
  },
}));

vi.mock('@/lib/db', () => ({
  prisma: {
    userAnnotation: { findMany: mocks.annotationFindMany },
    movie: { findMany: mocks.movieFindMany },
    tvSeries: { findMany: mocks.tvFindMany },
  },
}));

function makeRequest(query = '?q=batman') {
  return new Request(`http://localhost/api/search${query}`);
}

function localMovie(id: number, tmdbId: number) {
  return {
    id,
    tmdbId,
    title: `Local Movie ${id}`,
    originalTitle: `Local Movie ${id}`,
    posterPath: null,
    voteAverage: 7,
    releaseDate: new Date('2020-01-01T00:00:00.000Z'),
    overview: null,
  };
}

function localTv(id: number, tmdbId: number) {
  return {
    id,
    tmdbId,
    name: `Local Series ${id}`,
    originalName: `Local Series ${id}`,
    posterPath: null,
    voteAverage: 7,
    firstAirDate: '2020-01-01',
    overview: null,
  };
}

describe('GET /api/search', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.searchAll.mockReset();
    mocks.searchMulti.mockReset();
    mocks.annotationFindMany.mockReset();
    mocks.movieFindMany.mockReset();
    mocks.tvFindMany.mockReset();

    mocks.auth.mockResolvedValue(null);
    mocks.searchAll.mockResolvedValue({ movies: [], tvSeries: [], persons: [] });
    mocks.searchMulti.mockResolvedValue({ page: 1, total_pages: 1, total_results: 0, results: [] });
    mocks.annotationFindMany.mockResolvedValue([]);
    mocks.movieFindMany.mockResolvedValue([]);
    mocks.tvFindMany.mockResolvedValue([]);
  });

  it('passes the requested page to TMDB and offsets the local DB search', async () => {
    mocks.searchMulti.mockResolvedValue({
      page: 3,
      total_pages: 5,
      total_results: 0,
      results: [],
    });

    const response = await GET(makeRequest('?q=batman&page=3'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.searchMulti).toHaveBeenCalledWith({ query: 'batman', page: 3 });
    expect(mocks.searchAll).toHaveBeenCalledWith('batman', 20);
    expect(body.page).toBe(3);
    expect(body.hasMore).toBe(true);
  });

  it('clamps page to 5 for TMDB quota sanity', async () => {
    const response = await GET(makeRequest('?q=batman&page=99'));

    expect(response.status).toBe(200);
    expect(mocks.searchMulti).toHaveBeenCalledWith({ query: 'batman', page: 5 });
    expect(mocks.searchAll).toHaveBeenCalledWith('batman', 40);
  });

  it('reports hasMore:false at the page clamp even when more pages exist', async () => {
    mocks.searchMulti.mockResolvedValue({ page: 5, total_pages: 9, total_results: 0, results: [] });
    mocks.searchAll.mockResolvedValue({
      movies: Array.from({ length: 10 }, (_, i) => localMovie(i + 1, 100 + i)),
      tvSeries: [],
      persons: [],
    });

    const response = await GET(makeRequest('?q=batman&page=5'));
    const body = await response.json();

    expect(body.page).toBe(5);
    expect(body.hasMore).toBe(false);
  });

  it('reports hasMore when a local type returned a full page even if TMDB is exhausted', async () => {
    mocks.searchAll.mockResolvedValue({
      movies: Array.from({ length: 10 }, (_, i) => localMovie(i + 1, 100 + i)),
      tvSeries: [],
      persons: [],
    });

    const response = await GET(makeRequest('?q=batman&page=1'));
    const body = await response.json();

    expect(body.hasMore).toBe(true);
  });

  it('annotates logged-in results with libraryStatus for local rows only', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'user-1' } });
    mocks.searchAll.mockResolvedValue({
      movies: [localMovie(11, 501)],
      tvSeries: [localTv(22, 502)],
      persons: [{ id: 33, tmdbId: 503, name: 'A Person', profilePath: null, popularity: 1, knownForDepartment: 'Acting' }],
    });
    mocks.searchMulti.mockResolvedValue({
      page: 1,
      total_pages: 1,
      total_results: 1,
      results: [
        { id: 999, media_type: 'movie', title: 'TMDB Only', poster_path: null, vote_average: 5 },
      ],
    });
    mocks.annotationFindMany.mockResolvedValue([
      { entityType: 'MOVIE', entityId: 11, watchStatus: 'WATCHED' },
    ]);

    const response = await GET(makeRequest('?q=batman'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.annotationFindMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        OR: [
          { entityType: 'MOVIE', entityId: 11 },
          { entityType: 'TV', entityId: 22 },
        ],
      },
      select: { entityType: true, entityId: true, watchStatus: true },
    });
    expect(body.movies[0].libraryStatus).toBe('WATCHED');
    expect(body.movies[1].libraryStatus).toBeNull();
    expect(body.tvSeries[0].libraryStatus).toBeNull();
    expect(body.persons[0].libraryStatus).toBeNull();
  });

  it('skips the annotation query when logged out and nulls every libraryStatus', async () => {
    mocks.searchAll.mockResolvedValue({
      movies: [localMovie(11, 501)],
      tvSeries: [],
      persons: [],
    });

    const response = await GET(makeRequest('?q=batman'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.annotationFindMany).not.toHaveBeenCalled();
    expect(body.movies[0].libraryStatus).toBeNull();
  });

  it('serves local movies when TMDB multi-search fails', async () => {
    mocks.searchAll.mockResolvedValue({
      movies: [localMovie(11, 501)],
      tvSeries: [],
      persons: [],
    });
    mocks.searchMulti.mockRejectedValue(new Error('TMDB down'));

    const response = await GET(makeRequest('?q=batman'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.hasMore).toBe(false);
    expect(body.movies).toHaveLength(1);
    expect(body.movies[0]).toEqual(
      expect.objectContaining({ id: 11, tmdbId: 501, source: 'db', title: 'Local Movie 11' }),
    );
  });

  it('dedupes TMDB results against local movies and within TMDB itself', async () => {
    mocks.searchAll.mockResolvedValue({
      movies: [localMovie(11, 501)],
      tvSeries: [],
      persons: [],
    });
    mocks.searchMulti.mockResolvedValue({
      page: 1,
      total_pages: 1,
      total_results: 3,
      results: [
        {
          id: 501,
          media_type: 'movie',
          title: 'TMDB Dup 501',
          poster_path: null,
          vote_average: 5,
        },
        { id: 999, media_type: 'movie', title: 'TMDB 999', poster_path: null, vote_average: 5 },
        {
          id: 999,
          media_type: 'movie',
          title: 'TMDB 999 Again',
          poster_path: null,
          vote_average: 5,
        },
      ],
    });

    const response = await GET(makeRequest('?q=batman'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.movies).toHaveLength(2);
    expect(body.movies[0].tmdbId).toBe(501);
    expect(body.movies[1].tmdbId).toBe(999);
    expect(body.movies[0]).toEqual(
      expect.objectContaining({ source: 'db', title: 'Local Movie 11' }),
    );
    expect(body.movies[1]).toEqual(expect.objectContaining({ source: 'tmdb', title: 'TMDB 999' }));
  });

  it('annotates TMDB-only results whose DB row sits beyond the local page', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'user-1' } });
    // Local page is empty: the matching DB rows exist but fell outside it,
    // so the TMDB-only results carry no DB id of their own.
    mocks.searchMulti.mockResolvedValue({
      page: 1,
      total_pages: 1,
      total_results: 2,
      results: [
        { id: 999, media_type: 'movie', title: 'TMDB Movie 999', poster_path: null, vote_average: 5 },
        { id: 888, media_type: 'tv', name: 'TMDB Series 888', poster_path: null, vote_average: 6 },
      ],
    });
    mocks.movieFindMany.mockResolvedValue([{ id: 77, tmdbId: 999 }]);
    mocks.tvFindMany.mockResolvedValue([{ id: 66, tmdbId: 888 }]);
    mocks.annotationFindMany.mockResolvedValue([
      { entityType: 'MOVIE', entityId: 77, watchStatus: 'WATCHING' },
      { entityType: 'TV', entityId: 66, watchStatus: 'WATCHED' },
    ]);

    const response = await GET(makeRequest('?q=batman'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.movieFindMany).toHaveBeenCalledWith({
      where: { tmdbId: { in: [999] } },
      select: { id: true, tmdbId: true },
    });
    expect(mocks.tvFindMany).toHaveBeenCalledWith({
      where: { tmdbId: { in: [888] } },
      select: { id: true, tmdbId: true },
    });
    expect(body.movies[0]).toEqual(
      expect.objectContaining({ tmdbId: 999, source: 'tmdb', libraryStatus: 'WATCHING' }),
    );
    expect(body.tvSeries[0]).toEqual(
      expect.objectContaining({ tmdbId: 888, source: 'tmdb', libraryStatus: 'WATCHED' }),
    );
  });
});
