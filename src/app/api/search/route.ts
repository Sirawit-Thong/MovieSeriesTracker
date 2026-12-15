
import {NextResponse} from 'next/server';
import {auth} from '@/lib/auth/config';
import {prisma} from '@/lib/db';
import {searchAll} from '@/lib/db/search';
import {TmdbClient} from '@/lib/tmdb/client';
import type {TmdbMultiSearchResult} from '@/lib/tmdb/types';

export async function GET(request: Request) {
  const {searchParams} = new URL(request.url);
  const query = searchParams.get('q')?.trim();

  if (!query) {
    return NextResponse.json(
      {error: 'Query parameter "q" is required'},
      {status: 400}
    );
  }

  // Page is clamped to 1..5: TMDB quota stays bounded and the matching
  // local DB offset (10 per type per page) stays small; invalid values
  // fall back to page 1 instead of erroring the search.
  const rawPage = Number(searchParams.get('page'));
  const page = Number.isInteger(rawPage) ? Math.min(Math.max(rawPage, 1), 5) : 1;
  const offset = (page - 1) * 10;

  const tmdbClient = new TmdbClient({language: 'en-US'});

  const [localResults, tmdbResults] = await Promise.all([
    searchAll(query, offset),
    tmdbClient.searchMulti({query, page}).catch((error) => {
      console.error('[search] TMDB multi-search failed:', error);
      return null;
    }),
  ]);

  const localMovieTmdbIds = new Set(localResults.movies.map((m) => m.tmdbId));
  const localTvTmdbIds = new Set(localResults.tvSeries.map((s) => s.tmdbId));
  const localPersonIds = new Set(localResults.persons.map((p) => p.tmdbId));

  const tmdbOnlyMovies: Array<{
    id: number;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    voteAverage: number | null;
    releaseDate: string | null;
    overview: string | null;
    source: 'tmdb';
    libraryStatus: null;
  }> = [];

  const tmdbOnlyTv: Array<{
    id: number;
    tmdbId: number;
    name: string;
    posterPath: string | null;
    voteAverage: number | null;
    firstAirDate: string | null;
    overview: string | null;
    source: 'tmdb';
    libraryStatus: null;
  }> = [];

  const tmdbOnlyPersons: Array<{
    id: number;
    tmdbId: number;
    name: string;
    profilePath: string | null;
    popularity: number | null;
    knownForDepartment: string | null;
    source: 'tmdb';
    libraryStatus: null;
  }> = [];

  if (tmdbResults?.results) {
    const seenMovieTmdbIds = new Set<number>();
    const seenTvTmdbIds = new Set<number>();
    const seenPersonTmdbIds = new Set<number>();

    for (const item of tmdbResults.results) {
      const tmdbItem = item as TmdbMultiSearchResult;

      if (tmdbItem.media_type === 'movie' && tmdbItem.id) {
        if (localMovieTmdbIds.has(tmdbItem.id) || seenMovieTmdbIds.has(tmdbItem.id)) continue;
        seenMovieTmdbIds.add(tmdbItem.id);

        tmdbOnlyMovies.push({
          id: tmdbItem.id,
          tmdbId: tmdbItem.id,
          title: tmdbItem.title || 'Unknown',
          posterPath: tmdbItem.poster_path || tmdbItem.backdrop_path || null,
          voteAverage: tmdbItem.vote_average || null,
          releaseDate: tmdbItem.release_date || null,
          overview: tmdbItem.overview || null,
          source: 'tmdb',
          libraryStatus: null,
        });
      } else if (tmdbItem.media_type === 'tv' && tmdbItem.id) {
        if (localTvTmdbIds.has(tmdbItem.id) || seenTvTmdbIds.has(tmdbItem.id)) continue;
        seenTvTmdbIds.add(tmdbItem.id);

        tmdbOnlyTv.push({
          id: tmdbItem.id,
          tmdbId: tmdbItem.id,
          name: tmdbItem.name || 'Unknown',
          posterPath: tmdbItem.poster_path || tmdbItem.backdrop_path || null,
          voteAverage: tmdbItem.vote_average || null,
          firstAirDate: tmdbItem.first_air_date || null,
          overview: tmdbItem.overview || null,
          source: 'tmdb',
          libraryStatus: null,
        });
      } else if (tmdbItem.media_type === 'person' && tmdbItem.id) {
        if (localPersonIds.has(tmdbItem.id) || seenPersonTmdbIds.has(tmdbItem.id)) continue;
        seenPersonTmdbIds.add(tmdbItem.id);

        tmdbOnlyPersons.push({
          id: tmdbItem.id,
          tmdbId: tmdbItem.id,
          name: tmdbItem.name || 'Unknown',
          profilePath: tmdbItem.profile_path || null,
          popularity: tmdbItem.popularity || null,
          knownForDepartment: tmdbItem.known_for_department || null,
          source: 'tmdb',
          libraryStatus: null,
        });
      }
    }
  }

  // In-library badges (logged-in only): local results carry DB ids, so one
  // batched annotation lookup annotates them. TMDB-only results carry no DB
  // id, but their DB row may exist beyond the current local page — resolve
  // those rows by tmdbId first, fold them into the same lookup, and mirror
  // each found status onto a tmdbId-keyed entry for the TMDB rows. Auth is
  // optional here — a session failure just means no badges, never a broken
  // search, and logged-out requests skip the extra queries entirely.
  let session = null;
  try {
    session = await auth();
  } catch {
    session = null;
  }
  const statusByKey = new Map<string, string | null>();
  if (session?.user?.id) {
    const tmdbMovieIds = tmdbOnlyMovies.map((m) => m.tmdbId);
    const tmdbTvIds = tmdbOnlyTv.map((s) => s.tmdbId);
    const extraMovies =
      tmdbMovieIds.length > 0
        ? await prisma.movie.findMany({
            where: {tmdbId: {in: tmdbMovieIds}},
            select: {id: true, tmdbId: true},
          })
        : [];
    const extraTv =
      tmdbTvIds.length > 0
        ? await prisma.tvSeries.findMany({
            where: {tmdbId: {in: tmdbTvIds}},
            select: {id: true, tmdbId: true},
          })
        : [];
    const tmdbKeyByDbKey = new Map<string, string>();
    for (const r of extraMovies) tmdbKeyByDbKey.set(`MOVIE:${r.id}`, `MOVIE:${r.tmdbId}`);
    for (const r of extraTv) tmdbKeyByDbKey.set(`TV:${r.id}`, `TV:${r.tmdbId}`);

    const pairs = [
      ...localResults.movies.map((m) => ({entityType: 'MOVIE', entityId: m.id})),
      ...localResults.tvSeries.map((s) => ({entityType: 'TV', entityId: s.id})),
      ...extraMovies.map((r) => ({entityType: 'MOVIE', entityId: r.id})),
      ...extraTv.map((r) => ({entityType: 'TV', entityId: r.id})),
    ];
    if (pairs.length > 0) {
      const annotations = await prisma.userAnnotation.findMany({
        where: {userId: session.user.id, OR: pairs},
        select: {entityType: true, entityId: true, watchStatus: true},
      });
      for (const a of annotations) {
        const dbKey = `${a.entityType}:${a.entityId}`;
        statusByKey.set(dbKey, a.watchStatus ?? null);
        const tmdbKey = tmdbKeyByDbKey.get(dbKey);
        if (tmdbKey) statusByKey.set(tmdbKey, a.watchStatus ?? null);
      }
    }
  }

  // hasMore: TMDB still has pages beyond this one, OR any local type
  // returned a full page (10) meaning more local rows likely follow —
  // the merged client dedupes overlaps between the two sources. Capped at
  // the page clamp (5): beyond it the server would re-serve page 5
  // forever, so the client must stop instead of looping no-op requests.
  const localFullPage =
    localResults.movies.length === 10 ||
    localResults.tvSeries.length === 10 ||
    localResults.persons.length === 10;
  const tmdbHasMore = !!tmdbResults && tmdbResults.page < tmdbResults.total_pages;
  const hasMore = page < 5 && (tmdbHasMore || localFullPage);

  return NextResponse.json({
    movies: [
      ...localResults.movies.map((m) => ({
        ...m,
        source: 'db' as const,
        libraryStatus: statusByKey.get(`MOVIE:${m.id}`) ?? null,
      })),
      ...tmdbOnlyMovies.map((m) => ({
        ...m,
        libraryStatus: statusByKey.get(`MOVIE:${m.tmdbId}`) ?? null,
      })),
    ],
    tvSeries: [
      ...localResults.tvSeries.map((s) => ({
        ...s,
        source: 'db' as const,
        libraryStatus: statusByKey.get(`TV:${s.id}`) ?? null,
      })),
      ...tmdbOnlyTv.map((s) => ({
        ...s,
        libraryStatus: statusByKey.get(`TV:${s.tmdbId}`) ?? null,
      })),
    ],
    persons: [
      ...localResults.persons.map((p) => ({...p, source: 'db' as const, libraryStatus: null})),
      ...tmdbOnlyPersons,
    ],
    page,
    hasMore,
  });
}
