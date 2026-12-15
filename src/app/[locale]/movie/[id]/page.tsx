import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {cache} from 'react';
import {setRequestLocale, getTranslations} from 'next-intl/server';
import {prisma} from '@/lib/db';
import MovieDetail from '@/components/movie/MovieDetail';
import AnnotationProvider from '@/components/user/AnnotationProvider';
import {getLocalizedField} from '@/lib/ingestion/translation-sync';
import {ensureMediaCredits} from '@/lib/ingestion/media-credit-sync';
import {resolveLocalizedTitles} from '@/lib/db/resolve-localized-titles';

type MoviePageProps = {
  params: Promise<{locale: string; id: string}>;
};

// Caps bound the client payload for popular titles; visible UI is
// unchanged for typical catalog sizes (gallery grid / video + cast
// scroll rows render at most a few dozen items).
const IMAGE_TAKE = 120;
const VIDEO_TAKE = 50;
const CAST_TAKE = 100;
const CREW_TAKE = 200;

/**
 * Fetch a movie by its TMDB ID with all related data.
 * Includes direct relations and polymorphic sub-resources.
 * Returns null if no movie is found.
 */
const getMovieById = cache(async function getMovieById(id: number, locale: string) {
  const movie = await prisma.movie.findUnique({
    where: {tmdbId: id},
    include: {
      genres: {include: {genre: true}},
      productionCompanies: {include: {company: true}},
      productionCountries: {include: {country: true}},
      spokenLanguages: {include: {language: true}},
      collection: true,
      castCredits: {
        include: {person: true},
        orderBy: {order: 'asc'},
        take: CAST_TAKE,
      },
      crewCredits: {
        include: {person: true},
        take: CREW_TAKE,
      },
      watchProviders: {include: {provider: true}},
      releaseDates: true,
      contentRatings: true,
      altTitles: true,
    },
  });

  if (!movie) return null;

  const hasCredits = movie.castCredits.length > 0 || movie.crewCredits.length > 0;
  if (!hasCredits) {
    await ensureMediaCredits('movie', movie.id, id);
    const [castCredits, crewCredits] = await Promise.all([
      prisma.castCredit.findMany({
        where: {movieId: movie.id},
        include: {person: true},
        orderBy: {order: 'asc'},
        take: CAST_TAKE,
      }),
      prisma.crewCredit.findMany({
        where: {movieId: movie.id},
        include: {person: true},
        take: CREW_TAKE,
      }),
    ]);
    movie.castCredits = castCredits;
    movie.crewCredits = crewCredits;
  }

  // Sub-resources: polymorphic tables (use movie.id = DB PK).
  // `data` is fetched server-side only for getLocalizedField below and
  // stripped before the rows reach the client (chips render the rest).
  const [images, videos, externalIds, translations, recommendations, imageGroups] =
    await Promise.all([
      prisma.mediaImage.findMany({
        where: {entityType: 'movie', entityId: movie.id},
        orderBy: {voteAverage: 'desc'},
        take: IMAGE_TAKE,
      }),
      prisma.mediaVideo.findMany({
        where: {entityType: 'movie', entityId: movie.id},
        take: VIDEO_TAKE,
      }),
      prisma.externalId.findFirst({
        where: {entityType: 'movie', entityId: movie.id},
      }),
      prisma.translation.findMany({
        where: {entityType: 'movie', entityId: movie.id},
        select: {id: true, iso6391: true, name: true, englishName: true, data: true},
      }),
      prisma.recommendation.findMany({
        where: {sourceType: 'movie', sourceId: movie.id},
        orderBy: {position: 'asc'},
      }),
      prisma.mediaImage.groupBy({
        by: ['imageType'],
        where: {entityType: 'movie', entityId: movie.id},
        _count: {_all: true},
      }),
    ]);

  const imageCounts = {
    total: imageGroups.reduce((sum, g) => sum + g._count._all, 0),
    backdrop: imageGroups.find((g) => g.imageType === 'backdrop')?._count._all ?? 0,
    poster: imageGroups.find((g) => g.imageType === 'poster')?._count._all ?? 0,
  };

  const recMovieIds = recommendations
    .filter((r) => r.targetType === 'movie')
    .map((r) => r.targetId);
  const recTvIds = recommendations
    .filter((r) => r.targetType === 'tv')
    .map((r) => r.targetId);

  const [recMovies, recTv] = await Promise.all([
    recMovieIds.length > 0
      ? prisma.movie.findMany({
          where: {tmdbId: {in: recMovieIds}},
          select: {
            id: true,
            tmdbId: true,
            title: true,
            posterPath: true,
            voteAverage: true,
            releaseDate: true,
          },
        })
      : [],
    recTvIds.length > 0
      ? prisma.tvSeries.findMany({
          where: {tmdbId: {in: recTvIds}},
          select: {
            id: true,
            tmdbId: true,
            name: true,
            posterPath: true,
            voteAverage: true,
            firstAirDate: true,
          },
        })
      : [],
  ]);

  const recLocalizedTitles = await resolveLocalizedTitles(
    locale,
    [
      ...recMovies.map((m) => ({id: m.id, tmdbId: m.tmdbId, type: 'movie' as const, title: m.title})),
      ...recTv.map((t) => ({id: t.id, tmdbId: t.tmdbId, type: 'tv' as const, name: t.name})),
    ],
    {filterTranslationsByLocale: true},
  );

  return {
    ...movie,
    images,
    imageCounts,
    videos,
    externalIds,
    // Chips render only these fields; `data` stayed server-side above.
    translations: translations.map((tr) => ({
      id: tr.id,
      name: tr.name,
      englishName: tr.englishName,
      iso6391: tr.iso6391,
    })),
    recommendations: [
      ...recMovies.map((m) => ({
        ...m,
        title: recLocalizedTitles[`movie:${m.tmdbId}`] || m.title,
        mediaType: 'movie' as const,
      })),
      ...recTv.map((tv) => ({
        id: tv.id,
        tmdbId: tv.tmdbId,
        title: recLocalizedTitles[`tv:${tv.tmdbId}`] || tv.name,
        posterPath: tv.posterPath,
        voteAverage: tv.voteAverage,
        releaseDate: tv.firstAirDate,
        mediaType: 'tv' as const,
      })),
    ],
    localized: {
      title: getLocalizedField(translations, locale, 'title', movie.title),
      overview: getLocalizedField(translations, locale, 'overview', movie.overview),
      tagline: getLocalizedField(translations, locale, 'tagline', movie.tagline),
    },
  };
});

export async function generateMetadata({
  params,
}: MoviePageProps): Promise<Metadata> {
  const {locale, id} = await params;
  const movieId = Number(id);
  if (!Number.isInteger(movieId)) {
    notFound();
  }
  const movie = await getMovieById(movieId, locale);

  if (!movie) {
    const tCommon = await getTranslations({locale, namespace: 'Common'});
    return {title: tCommon('movieNotFound')};
  }

  const title = movie.localized?.title ?? movie.title;
  const overview = movie.localized?.overview ?? movie.overview;

  return {
    title: `${title} | Movie Series Tracker`,
    description: overview?.slice(0, 160) ?? title,
    openGraph: {
      title,
      description: overview ?? undefined,
      images: movie.backdropPath
        ? [`https://image.tmdb.org/t/p/w1280${movie.backdropPath}`]
        : undefined,
    },
  };
}

export default async function MoviePage({params}: MoviePageProps) {
  const {locale, id} = await params;
  setRequestLocale(locale);

  const movieId = Number(id);
  if (!Number.isInteger(movieId)) {
    notFound();
  }

  const movie = await getMovieById(movieId, locale);

  if (!movie) {
    notFound();
  }

  return (
    <AnnotationProvider entityType="MOVIE" entityId={movie.id}>
      <MovieDetail movie={movie} locale={locale} />
    </AnnotationProvider>
  );
}
