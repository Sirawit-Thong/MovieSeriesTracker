
import {NextResponse} from 'next/server';
import {auth} from '@/lib/auth/config';
import {prisma} from '@/lib/db';
import {resolveLocalizedTitles} from '@/lib/db/resolve-localized-titles';
import type {WatchStatus} from '../../../../generated/prisma/client';

const VALID_ENTITY_TYPES = ['MOVIE', 'TV'] as const;
const VALID_WATCH_STATUSES: readonly WatchStatus[] = [
  'WATCHED',
  'WATCHING',
  'WANT_TO_WATCH',
  'DROPPED',
] as const;

export async function GET(request: Request) {
  let session;
  try {
    session = await auth();
  } catch {
    return NextResponse.json({error: 'Internal server error'}, {status: 500});
  }
  if (!session?.user?.id) {
    return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  }

  const {searchParams} = new URL(request.url);
  const entityTypeParam = searchParams.get('entityType');
  if (
    entityTypeParam &&
    !VALID_ENTITY_TYPES.includes(entityTypeParam as typeof VALID_ENTITY_TYPES[number])
  ) {
    return NextResponse.json(
      {error: `Invalid entityType: ${entityTypeParam}. Must be one of: ${VALID_ENTITY_TYPES.join(', ')}`},
      {status: 400}
    );
  }
  const entityType = entityTypeParam as 'MOVIE' | 'TV' | null;
  const statusParam = searchParams.get('status');
  if (statusParam && !VALID_WATCH_STATUSES.includes(statusParam as WatchStatus)) {
    return NextResponse.json(
      {error: `Invalid status: ${statusParam}. Must be one of: ${VALID_WATCH_STATUSES.join(', ')}`},
      {status: 400}
    );
  }
  const status = statusParam as WatchStatus | null;
  const search = searchParams.get('search');
  const sortBy = searchParams.get('sortBy') ?? 'updatedAt';
  const locale = searchParams.get('locale') ?? 'en';
  const countryRaw = searchParams.getAll('country');
  const countryCodes = countryRaw.length > 0 ? countryRaw : null;

  const genreIds: number[] = [];
  for (const raw of searchParams.getAll('genre')) {
    const value = Number(raw);
    if (raw.trim() === '' || !Number.isInteger(value)) {
      return NextResponse.json(
        {error: `Invalid genre: ${raw}. Must be an integer genre id`},
        {status: 400}
      );
    }
    genreIds.push(value);
  }

  const yearParam = searchParams.get('year');
  let year: number | null = null;
  if (yearParam !== null) {
    const value = Number(yearParam);
    if (yearParam.trim() === '' || !Number.isInteger(value) || value < 1800 || value > 2100) {
      return NextResponse.json(
        {error: `Invalid year: ${yearParam}. Must be an integer between 1800 and 2100`},
        {status: 400}
      );
    }
    year = value;
  }

  const minPersonalParam = searchParams.get('minPersonalRating');
  let minPersonalRating: number | null = null;
  if (minPersonalParam !== null) {
    const value = Number(minPersonalParam);
    if (
      minPersonalParam.trim() === '' ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 5
    ) {
      return NextResponse.json(
        {error: `Invalid minPersonalRating: ${minPersonalParam}. Must be an integer between 1 and 5`},
        {status: 400}
      );
    }
    minPersonalRating = value;
  }

  const minTmdbParam = searchParams.get('minTmdbRating');
  let minTmdbRating: number | null = null;
  if (minTmdbParam !== null) {
    const value = Number(minTmdbParam);
    if (minTmdbParam.trim() === '' || !Number.isFinite(value) || value < 0 || value > 10) {
      return NextResponse.json(
        {error: `Invalid minTmdbRating: ${minTmdbParam}. Must be a number between 0 and 10`},
        {status: 400}
      );
    }
    minTmdbRating = value;
  }
  const limit = Math.min(Math.max(Number(searchParams.get('limit')) || 100, 1), 500);
  const offset = Math.max(Math.floor(Number(searchParams.get('offset')) || 0), 0);

  // Synthetic watchlist items are WANT_TO_WATCH: only include them when no
  // status filter is requested or the filter is WANT_TO_WATCH.
  const includeWatchlistItems = !status || status === 'WANT_TO_WATCH';

  // Fetch annotations, watchlist items, and (only under a status filter) the
  // dedupe keys under ANY status — in parallel where independent. Without a
  // status filter the main annotations are already unfiltered, so the dedupe
  // keys derive from them and no second query is needed.
  const [annotations, watchlistItems, allAnnotations] = await Promise.all([
    prisma.userAnnotation.findMany({
      where: {
        userId: session.user.id,
        ...(entityType ? {entityType} : {}),
        ...(status ? {watchStatus: status} : {}),
      },
      orderBy: sortBy === 'rating' ? {personalRating: 'desc'} : {updatedAt: 'desc'},
    }),
    includeWatchlistItems
      ? prisma.watchlistItem.findMany({
          where: {
            watchlist: {userId: session.user.id},
            ...(entityType ? {entityType: entityType === 'MOVIE' ? 'MOVIE' : 'TV'} : {}),
          },
          include: {watchlist: {select: {name: true}}},
        })
      : [],
    status
      ? prisma.userAnnotation.findMany({
          where: {
            userId: session.user.id,
            ...(entityType ? {entityType} : {}),
          },
          select: {entityType: true, entityId: true},
        })
      : [],
  ]);
  const annotatedSource = status ? allAnnotations : annotations;
  const annotatedKeys = new Set(
    annotatedSource.map((a) => `${a.entityType}:${a.entityId}`)
  );

  // Also dedupe the same entity appearing in multiple watchlists (keep first).
  const seenWatchlistKeys = new Set<string>();
  const unannotatedWatchlistItems = includeWatchlistItems
    ? watchlistItems.filter((wi) => {
        const key = `${wi.entityType}:${wi.entityId}`;
        if (annotatedKeys.has(key) || seenWatchlistKeys.has(key)) return false;
        seenWatchlistKeys.add(key);
        return true;
      })
    : [];

  const annMovieIds = annotations
    .filter((a) => a.entityType === 'MOVIE')
    .map((a) => a.entityId);
  const annTvIds = annotations
    .filter((a) => a.entityType === 'TV')
    .map((a) => a.entityId);

  const wlMovieIds = unannotatedWatchlistItems
    .filter((a) => a.entityType === 'MOVIE')
    .map((a) => a.entityId);
  const wlTvIds = unannotatedWatchlistItems
    .filter((a) => a.entityType === 'TV')
    .map((a) => a.entityId);

  const allMovieIds = [...new Set([...annMovieIds, ...wlMovieIds])];
  const allTvIds = [...new Set([...annTvIds, ...wlTvIds])];

  const [movies, tvSeries] = await Promise.all([
    allMovieIds.length > 0
      ? prisma.movie.findMany({
          where: {id: {in: allMovieIds}},
          select: {
            id: true, title: true, posterPath: true,
            voteAverage: true, overview: true, releaseDate: true,
            tmdbId: true,
            productionCountries: {select: {iso31661: true}},
            genres: {select: {genreId: true}},
          },
        })
      : [],
    allTvIds.length > 0
      ? prisma.tvSeries.findMany({
          where: {id: {in: allTvIds}},
          select: {
            id: true, name: true, posterPath: true,
            voteAverage: true, overview: true, firstAirDate: true,
            numberOfSeasons: true, numberOfEpisodes: true,
            tmdbId: true,
            productionCountries: {select: {iso31661: true}},
            genres: {select: {genreId: true}},
          },
        })
      : [],
  ]);

  const movieMap = new Map(movies.map((m) => [m.id, m]));
  const tvMap = new Map(tvSeries.map((tv) => [tv.id, tv]));

  // Resolve localized titles for all movies/TV (locale-filtered, lean select;
  // resolver's DB-id fast path reuses the batch rows above).
  const localizedTitles = await resolveLocalizedTitles(
    locale,
    [
      ...movies.map((m) => ({id: m.id, tmdbId: m.tmdbId, type: 'movie' as const, title: m.title})),
      ...tvSeries.map((tv) => ({id: tv.id, tmdbId: tv.tmdbId, type: 'tv' as const, name: tv.name})),
    ],
    {filterTranslationsByLocale: true},
  );

  const annotatedResults = annotations.map((a) => {
    let localizedTitle = '';
    if (a.entityType === 'MOVIE') {
      const movie = movieMap.get(a.entityId);
      if (movie) {
        localizedTitle = localizedTitles[`movie:${movie.tmdbId}`] ?? movie.title;
      }
    } else if (a.entityType === 'TV') {
      const tv = tvMap.get(a.entityId);
      if (tv) {
        localizedTitle = localizedTitles[`tv:${tv.tmdbId}`] ?? tv.name;
      }
    }
    return {
      ...a,
      source: 'annotation' as const,
      localizedTitle,
      movie: a.entityType === 'MOVIE' ? movieMap.get(a.entityId) ?? null : null,
      tvSeries: a.entityType === 'TV' ? tvMap.get(a.entityId) ?? null : null,
    };
  });

  const watchlistResults = unannotatedWatchlistItems.map((wi) => {
    let localizedTitle = '';
    if (wi.entityType === 'MOVIE') {
      const movie = movieMap.get(wi.entityId);
      if (movie) {
        localizedTitle = localizedTitles[`movie:${movie.tmdbId}`] ?? movie.title;
      }
    } else if (wi.entityType === 'TV') {
      const tv = tvMap.get(wi.entityId);
      if (tv) {
        localizedTitle = localizedTitles[`tv:${tv.tmdbId}`] ?? tv.name;
      }
    }
    return {
      id: -wi.id, // Negative ID to distinguish from annotations
      userId: session.user!.id,
      entityType: wi.entityType,
      entityId: wi.entityId,
      watchStatus: 'WANT_TO_WATCH' as const,
      personalRating: null,
      currentEpisode: null,
      totalEpisodes: null,
      notes: null,
      watchDate: null,
      createdAt: wi.createdAt,
      updatedAt: wi.createdAt,
      source: 'watchlist' as const,
      localizedTitle,
      watchlistName: wi.watchlist.name,
      movie: wi.entityType === 'MOVIE' ? movieMap.get(wi.entityId) ?? null : null,
      tvSeries: wi.entityType === 'TV' ? tvMap.get(wi.entityId) ?? null : null,
    };
  });

  const allResults = [...annotatedResults, ...watchlistResults];

  type LibraryResult = (typeof allResults)[number];
  const releaseYearOf = (a: LibraryResult): number | null => {
    if (a.entityType === 'MOVIE') {
      const date = a.movie?.releaseDate;
      if (!date) return null;
      const value = date instanceof Date ? date.getUTCFullYear() : Number(String(date).slice(0, 4));
      return Number.isInteger(value) ? value : null;
    }
    const value = a.tvSeries?.firstAirDate ? Number(String(a.tvSeries.firstAirDate).slice(0, 4)) : NaN;
    return Number.isInteger(value) ? value : null;
  };
  const releaseTimeOf = (a: LibraryResult): number | null => {
    if (a.entityType === 'MOVIE') {
      const date = a.movie?.releaseDate;
      if (!date) return null;
      const value = date instanceof Date ? date.getTime() : Date.parse(String(date));
      return Number.isNaN(value) ? null : value;
    }
    const date = a.tvSeries?.firstAirDate;
    if (!date) return null;
    const value = Date.parse(String(date));
    return Number.isNaN(value) ? null : value;
  };

  // JS filters run before total/sort/slice; facets combine AND across facets
  // and OR within multi-valued facets (genre, country).
  let filtered = allResults;

  if (genreIds.length > 0) {
    filtered = filtered.filter((a) => {
      const genres = a.entityType === 'MOVIE' ? a.movie?.genres : a.tvSeries?.genres;
      return !!genres && genres.some((g) => genreIds.includes(g.genreId));
    });
  }

  if (year !== null) {
    filtered = filtered.filter((a) => releaseYearOf(a) === year);
  }

  if (minPersonalRating !== null) {
    filtered = filtered.filter(
      (a) => a.personalRating != null && a.personalRating >= minPersonalRating,
    );
  }

  if (minTmdbRating !== null) {
    filtered = filtered.filter((a) => {
      const voteAverage =
        a.entityType === 'MOVIE' ? a.movie?.voteAverage : a.tvSeries?.voteAverage;
      return voteAverage != null && voteAverage >= minTmdbRating;
    });
  }

  // Filter by country (JS, from the already-selected productionCountries;
  // items with no production-country rows are excluded while active).
  if (countryCodes && countryCodes.length > 0) {
    filtered = filtered.filter((a) => {
      const countries =
        a.entityType === 'MOVIE' ? a.movie?.productionCountries : a.tvSeries?.productionCountries;
      if (!countries || countries.length === 0) return false;
      return countries.some((c) => countryCodes.includes(c.iso31661));
    });
  }

  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter((a) => {
      if (a.entityType === 'MOVIE' && a.movie) {
        return (
          a.movie.title.toLowerCase().includes(q) ||
          (a.localizedTitle ? a.localizedTitle.toLowerCase().includes(q) : false)
        );
      }
      if (a.entityType === 'TV' && a.tvSeries) {
        return (
          a.tvSeries.name.toLowerCase().includes(q) ||
          (a.localizedTitle ? a.localizedTitle.toLowerCase().includes(q) : false)
        );
      }
      return false;
    });
  }

  // Sort merged results, then slice the requested page. Title sort uses the
  // displayed (localized) title; every mode falls back to a total-order
  // tiebreaker (entityType, then entityId) so offset pages never overlap.
  const collator = new Intl.Collator(locale === 'th' ? 'th' : 'en', {
    numeric: true,
    sensitivity: 'base',
  });
  type FilteredItem = (typeof filtered)[number];
  const displayedTitle = (r: FilteredItem) =>
    r.localizedTitle?.trim()
      ? r.localizedTitle
      : r.entityType === 'MOVIE'
        ? (r.movie?.title ?? '')
        : (r.tvSeries?.name ?? '');
  const tiebreak = (a: FilteredItem, b: FilteredItem) =>
    a.entityType === b.entityType
      ? a.entityId - b.entityId
      : a.entityType < b.entityType
        ? -1
        : 1;
  const sorted = [...filtered].sort((a, b) => {
    let primary = 0;
    if (sortBy === 'rating') {
      primary = (b.personalRating ?? -Infinity) - (a.personalRating ?? -Infinity);
    } else if (sortBy === 'title') {
      primary = collator.compare(displayedTitle(a), displayedTitle(b));
    } else if (sortBy === 'releaseDate') {
      // Merged JS sort is authoritative (as for title); missing dates last.
      const aTime = releaseTimeOf(a);
      const bTime = releaseTimeOf(b);
      if (aTime === null && bTime === null) primary = 0;
      else if (aTime === null) primary = 1;
      else if (bTime === null) primary = -1;
      else primary = bTime - aTime;
    } else if (sortBy === 'addedAt') {
      primary = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    } else {
      primary = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
    return primary && !Number.isNaN(primary) ? primary : tiebreak(a, b);
  });

  return NextResponse.json({
    items: sorted.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
  });
}
