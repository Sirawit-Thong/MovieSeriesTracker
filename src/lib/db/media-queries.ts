
import {prisma} from '../db';

/**
 * Common select fields for media card display.
 * Keeps queries lean by only fetching what the UI needs.
 */
const MEDIA_SELECT = {
  id: true,
  tmdbId: true,
  title: true,
  posterPath: true,
  voteAverage: true,
  releaseDate: true,
} as const;

export type ListSort = 'popularity' | 'rating' | 'year' | 'title';

export type ListQueryOptions = {
  sort?: ListSort;
  year?: number;
  minRating?: number;
};

// Listing pages are server components: invalid params sanitize to safe
// defaults instead of erroring.
export function parseListSort(raw: string | null | undefined): ListSort {
  return raw === 'rating' || raw === 'year' || raw === 'title' ? raw : 'popularity';
}

export function parseListYear(raw: string | null | undefined): number | undefined {
  if (raw == null || raw.trim() === '') return undefined;
  const year = Number(raw);
  return Number.isInteger(year) && year >= 1800 && year <= 2100 ? year : undefined;
}

export function parseListMinRating(raw: string | null | undefined): number | undefined {
  if (raw == null || raw.trim() === '') return undefined;
  const rating = Number(raw);
  return Number.isFinite(rating) && rating >= 0 && rating <= 10 ? rating : undefined;
}


export async function getTrendingMovies(limit = 20) {
  return prisma.movie.findMany({
    select: MEDIA_SELECT,
    orderBy: [{popularity: 'desc'}, {tmdbId: 'asc'}],
    take: limit,
  });
}

// Popular quality floors (tier 1 strict, tier 2 relaxed). Tier 3 has no
// floors, so Popular fills to the catalog extent without Trending overlap.
const POPULAR_MIN_VOTE_AVERAGE = 7;
const POPULAR_MIN_VOTE_COUNT = 500;
const POPULAR_RELAXED_MIN_VOTE_AVERAGE = 6;
const POPULAR_RELAXED_MIN_VOTE_COUNT = 100;

/**
 * Get popular movies ranked by voteCount descending (ties: popularity
 * descending), with quality-floor tiers. Trending ids passed via
 * `excludeTmdbIds` are excluded in every tier, so Popular ∩ Trending = ∅
 * by construction; Popular is never backfilled from Trending.
 * @param limit - Maximum number of results (default: 20)
 * @param excludeTmdbIds - Tmdb ids to exclude in every tier (e.g. Trending)
 */
export async function getPopularMovies(limit = 20, excludeTmdbIds: readonly number[] = []) {
  let excluded = [...excludeTmdbIds];
  let results = await prisma.movie.findMany({
    where: {
      tmdbId: {notIn: excluded},
      voteAverage: {gte: POPULAR_MIN_VOTE_AVERAGE},
      voteCount: {gte: POPULAR_MIN_VOTE_COUNT},
    },
    select: MEDIA_SELECT,
    orderBy: [{voteCount: 'desc'}, {popularity: 'desc'}, {tmdbId: 'asc'}],
    take: limit,
  });
  excluded = [...excluded, ...results.map((m) => m.tmdbId)];

  if (results.length < limit) {
    const tier2 = await prisma.movie.findMany({
      where: {
        tmdbId: {notIn: excluded},
        voteAverage: {gte: POPULAR_RELAXED_MIN_VOTE_AVERAGE},
        voteCount: {gte: POPULAR_RELAXED_MIN_VOTE_COUNT},
      },
      select: MEDIA_SELECT,
      orderBy: [{voteCount: 'desc'}, {popularity: 'desc'}, {tmdbId: 'asc'}],
      take: limit - results.length,
    });
    results = [...results, ...tier2];
    excluded = [...excluded, ...tier2.map((m) => m.tmdbId)];
  }

  if (results.length < limit) {
    const tier3 = await prisma.movie.findMany({
      where: {tmdbId: {notIn: excluded}},
      select: MEDIA_SELECT,
      orderBy: [{popularity: 'desc'}, {tmdbId: 'asc'}],
      take: limit - results.length,
    });
    results = [...results, ...tier3];
  }

  return results;
}

export async function getTopRatedMovies(limit = 20) {
  return prisma.movie.findMany({
    select: MEDIA_SELECT,
    orderBy: [{voteAverage: 'desc'}, {tmdbId: 'asc'}],
    take: limit,
  });
}


export async function getTrendingTvSeries(limit = 20) {
  return prisma.tvSeries.findMany({
    select: {
      id: true,
      tmdbId: true,
      name: true,
      posterPath: true,
      voteAverage: true,
      firstAirDate: true,
    },
    orderBy: [{popularity: 'desc'}, {tmdbId: 'asc'}],
    take: limit,
  });
}

/**
 * Get popular TV series ranked by voteCount descending (ties: popularity
 * descending), with quality-floor tiers. Trending ids passed via
 * `excludeTmdbIds` are excluded in every tier, so Popular ∩ Trending = ∅
 * by construction; Popular is never backfilled from Trending.
 * @param limit - Maximum number of results (default: 20)
 * @param excludeTmdbIds - Tmdb ids to exclude in every tier (e.g. Trending)
 */
export async function getPopularTvSeries(limit = 20, excludeTmdbIds: readonly number[] = []) {
  let excluded = [...excludeTmdbIds];
  let results = await prisma.tvSeries.findMany({
    where: {
      tmdbId: {notIn: excluded},
      voteAverage: {gte: POPULAR_MIN_VOTE_AVERAGE},
      voteCount: {gte: POPULAR_MIN_VOTE_COUNT},
    },
    select: {
      id: true,
      tmdbId: true,
      name: true,
      posterPath: true,
      voteAverage: true,
      firstAirDate: true,
    },
    orderBy: [{voteCount: 'desc'}, {popularity: 'desc'}, {tmdbId: 'asc'}],
    take: limit,
  });
  excluded = [...excluded, ...results.map((t) => t.tmdbId)];

  if (results.length < limit) {
    const tier2 = await prisma.tvSeries.findMany({
      where: {
        tmdbId: {notIn: excluded},
        voteAverage: {gte: POPULAR_RELAXED_MIN_VOTE_AVERAGE},
        voteCount: {gte: POPULAR_RELAXED_MIN_VOTE_COUNT},
      },
      select: {
        id: true,
        tmdbId: true,
        name: true,
        posterPath: true,
          voteAverage: true,
          firstAirDate: true,
      },
      orderBy: [{voteCount: 'desc'}, {popularity: 'desc'}, {tmdbId: 'asc'}],
      take: limit - results.length,
    });
    results = [...results, ...tier2];
    excluded = [...excluded, ...tier2.map((t) => t.tmdbId)];
  }

  if (results.length < limit) {
    const tier3 = await prisma.tvSeries.findMany({
      where: {tmdbId: {notIn: excluded}},
      select: {
        id: true,
        tmdbId: true,
        name: true,
        posterPath: true,
          voteAverage: true,
          firstAirDate: true,
      },
      orderBy: [{popularity: 'desc'}, {tmdbId: 'asc'}],
      take: limit - results.length,
    });
    results = [...results, ...tier3];
  }

  return results;
}

export async function getTopRatedTvSeries(limit = 20) {
  return prisma.tvSeries.findMany({
    select: {
      id: true,
      tmdbId: true,
      name: true,
      posterPath: true,
      voteAverage: true,
      firstAirDate: true,
    },
    orderBy: [{voteAverage: 'desc'}, {tmdbId: 'asc'}],
    take: limit,
  });
}


export async function getPopularPeople(limit = 20) {
  return prisma.person.findMany({
    select: {
      id: true,
      name: true,
      profilePath: true,
      popularity: true,
      knownForDepartment: true,
    },
    orderBy: {popularity: 'desc'},
    take: limit,
  });
}


export async function getMoviesList(
  limit = 20,
  offset = 0,
  genreId?: number,
  countryCodes?: string[],
  collectionId?: number,
  options: ListQueryOptions = {},
) {
  const conditions: Record<string, unknown>[] = [];
  if (genreId) conditions.push({genres: {some: {genreId}}});
  // Movie.collectionId is the populated relation (ingestion upserts it);
  // the CollectionMovie junction is never written, so filter on the FK.
  if (collectionId) conditions.push({collectionId});
  if (countryCodes?.length) {
    conditions.push({productionCountries: {some: {iso31661: {in: countryCodes}}}});
  }
  if (options.year != null) {
    conditions.push({
      releaseDate: {
        gte: new Date(Date.UTC(options.year, 0, 1)),
        lt: new Date(Date.UTC(options.year + 1, 0, 1)),
      },
    });
  }
  if (options.minRating != null) {
    conditions.push({voteAverage: {gte: options.minRating}});
  }
  const where = conditions.length > 0 ? {AND: conditions} : {};
  const orderBy =
    options.sort === 'rating'
      ? [{voteAverage: {sort: 'desc', nulls: 'last'} as const}, {tmdbId: 'asc' as const}]
      : options.sort === 'year'
        ? [{releaseDate: {sort: 'desc', nulls: 'last'} as const}, {tmdbId: 'asc' as const}]
        : options.sort === 'title'
          ? [{title: 'asc' as const}, {tmdbId: 'asc' as const}]
          : [{popularity: 'desc' as const}, {tmdbId: 'asc' as const}];
  const [items, total] = await Promise.all([
    prisma.movie.findMany({
      where,
      select: {
        ...MEDIA_SELECT, releaseDate: true,
        productionCountries: {select: {iso31661: true}},
      },
      orderBy,
      take: limit,
      skip: offset,
    }),
    prisma.movie.count({where}),
  ]);
  return {items, total};
}

export async function getTvSeriesList(
  limit = 20,
  offset = 0,
  genreId?: number,
  countryCodes?: string[],
  options: ListQueryOptions = {},
) {
  const conditions: Record<string, unknown>[] = [];
  if (genreId) conditions.push({genres: {some: {genreId}}});
  if (countryCodes?.length) {
    conditions.push({productionCountries: {some: {iso31661: {in: countryCodes}}}});
  }
  if (options.year != null) {
    // firstAirDate is an ISO date string, so the year range compares lexically.
    conditions.push({
      firstAirDate: {gte: `${options.year}-01-01`, lt: `${options.year + 1}-01-01`},
    });
  }
  if (options.minRating != null) {
    conditions.push({voteAverage: {gte: options.minRating}});
  }
  const where = conditions.length > 0 ? {AND: conditions} : {};
  const orderBy =
    options.sort === 'rating'
      ? [{voteAverage: {sort: 'desc', nulls: 'last'} as const}, {tmdbId: 'asc' as const}]
      : options.sort === 'year'
        ? [{firstAirDate: {sort: 'desc', nulls: 'last'} as const}, {tmdbId: 'asc' as const}]
        : options.sort === 'title'
          ? [{name: 'asc' as const}, {tmdbId: 'asc' as const}]
          : [{popularity: 'desc' as const}, {tmdbId: 'asc' as const}];
  const [items, total] = await Promise.all([
    prisma.tvSeries.findMany({
      where,
      select: {
        id: true, tmdbId: true, name: true, posterPath: true,
        voteAverage: true, firstAirDate: true,
        productionCountries: {select: {iso31661: true}},
      },
      orderBy,
      take: limit,
      skip: offset,
    }),
    prisma.tvSeries.count({where}),
  ]);
  return {items, total};
}

export async function getPeopleList(limit = 20, offset = 0) {
  const [items, total] = await Promise.all([
    prisma.person.findMany({
      select: {
        id: true, tmdbId: true, name: true, profilePath: true, popularity: true,
        knownForDepartment: true,
      },
      orderBy: {popularity: 'desc'},
      take: limit,
      skip: offset,
    }),
    prisma.person.count(),
  ]);
  return {items, total};
}


export type MediaItem = {
  id: number;
  tmdbId: number;
  title: string;
  posterPath: string | null;
  // Optional: card consumers don't render these, and MEDIA_SELECT no longer fetches them.
  backdropPath?: string | null;
  voteAverage: number | null;
  overview?: string | null;
  releaseDate?: string | Date | null;
};

/**
 * Normalize a database record into a MediaItem.
 * Movies use `title` + `releaseDate`, TV series use `name` + `firstAirDate`.
 */
export function toMediaItem(
  record: Record<string, unknown>,
  _type: 'movie' | 'tv'
): MediaItem {
  return {
    id: record.id as number,
    tmdbId: record.tmdbId as number,
    title: (record.title ?? record.name) as string,
    posterPath: record.posterPath as string | null,
    backdropPath: record.backdropPath as string | null,
    voteAverage: record.voteAverage as number | null,
    overview: record.overview as string | null,
    releaseDate: (record.releaseDate ?? record.firstAirDate) as string | Date | null,
  };
}

export async function getAllGenres() {
  return prisma.genre.findMany({
    orderBy: {name: 'asc'},
    select: {id: true, name: true},
  });
}

/**
 * Get all production countries with movie/TV counts.
 * Ordered by total count descending (most content first).
 */
export async function getAllCountries() {
  const countries = await prisma.productionCountry.findMany({
    where: {
      OR: [
        {movies: {some: {}}},
        {tvSeries: {some: {}}},
      ],
    },
    select: {
      iso31661: true,
      name: true,
      _count: {
        select: {movies: true, tvSeries: true},
      },
    },
  });
  return countries
    .map((c) => ({
      iso31661: c.iso31661,
      name: c.name,
      movieCount: c._count.movies,
      tvCount: c._count.tvSeries,
      totalCount: c._count.movies + c._count.tvSeries,
    }))
    .sort((a, b) => b.totalCount - a.totalCount);
}
