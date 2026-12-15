
import {prisma} from '../db';

const DEFAULT_LIMIT = 10;

const MOVIE_SELECT = {
  id: true,
  tmdbId: true,
  title: true,
  originalTitle: true,
  posterPath: true,
  voteAverage: true,
  releaseDate: true,
  overview: true,
} as const;

const TV_SERIES_SELECT = {
  id: true,
  tmdbId: true,
  name: true,
  originalName: true,
  posterPath: true,
  voteAverage: true,
  firstAirDate: true,
  overview: true,
} as const;

const PERSON_SELECT = {
  id: true,
  tmdbId: true,
  name: true,
  profilePath: true,
  popularity: true,
  knownForDepartment: true,
} as const;


/**
 * Search movies by title or originalTitle (case-insensitive).
 * @param query - Search string to match against title fields
 * @param limit - Maximum number of results (default: 10)
 */
export async function searchMovies(query: string, limit = DEFAULT_LIMIT, offset = 0) {
  return prisma.movie.findMany({
    where: {
      OR: [
        {title: {contains: query, mode: 'insensitive'}},
        {originalTitle: {contains: query, mode: 'insensitive'}},
      ],
    },
    select: MOVIE_SELECT,
    orderBy: [{popularity: {sort: 'desc', nulls: 'last'}}, {tmdbId: 'asc'}],
    take: limit,
    skip: offset,
  });
}

/**
 * Search TV series by name or originalName (case-insensitive).
 * @param query - Search string to match against name fields
 * @param limit - Maximum number of results (default: 10)
 */
export async function searchTvSeries(query: string, limit = DEFAULT_LIMIT, offset = 0) {
  return prisma.tvSeries.findMany({
    where: {
      OR: [
        {name: {contains: query, mode: 'insensitive'}},
        {originalName: {contains: query, mode: 'insensitive'}},
      ],
    },
    select: TV_SERIES_SELECT,
    orderBy: [{popularity: {sort: 'desc', nulls: 'last'}}, {tmdbId: 'asc'}],
    take: limit,
    skip: offset,
  });
}

/**
 * Search persons by name (case-insensitive).
 * @param query - Search string to match against name
 * @param limit - Maximum number of results (default: 10)
 */
export async function searchPersons(query: string, limit = DEFAULT_LIMIT, offset = 0) {
  return prisma.person.findMany({
    where: {
      name: {contains: query, mode: 'insensitive'},
    },
    select: PERSON_SELECT,
    orderBy: [{popularity: {sort: 'desc', nulls: 'last'}}, {tmdbId: 'asc'}],
    take: limit,
    skip: offset,
  });
}


export type SearchResult = {
  movies: Awaited<ReturnType<typeof searchMovies>>;
  tvSeries: Awaited<ReturnType<typeof searchTvSeries>>;
  persons: Awaited<ReturnType<typeof searchPersons>>;
};

export async function searchAll(query: string, offset = 0): Promise<SearchResult> {
  const [movies, tvSeries, persons] = await Promise.all([
    searchMovies(query, DEFAULT_LIMIT, offset),
    searchTvSeries(query, DEFAULT_LIMIT, offset),
    searchPersons(query, DEFAULT_LIMIT, offset),
  ]);

  return {movies, tvSeries, persons};
}
