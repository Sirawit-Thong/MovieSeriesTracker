import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {cache} from 'react';
import {setRequestLocale, getTranslations} from 'next-intl/server';
import {prisma} from '@/lib/db';
import {auth} from '@/lib/auth/config';
import TvDetail from '@/components/tv/TvDetail';
import AnnotationProvider from '@/components/user/AnnotationProvider';
import {getLocalizedField} from '@/lib/ingestion/translation-sync';
import {ensureMediaCredits} from '@/lib/ingestion/media-credit-sync';
import {resolveLocalizedTitles} from '@/lib/db/resolve-localized-titles';

type TvPageProps = {
  params: Promise<{locale: string; id: string}>;
};

// Caps bound the client payload for popular titles; visible UI is
// unchanged for typical catalog sizes (gallery grid / video + cast
// scroll rows render at most a few dozen items). Seasons/episodes are
// uncapped: SeasonList renders every season and episodes expand per season.
const IMAGE_TAKE = 120;
const VIDEO_TAKE = 50;
const CAST_TAKE = 100;
const CREW_TAKE = 200;

/**
 * Fetch a TV series by its TMDB ID with all related data.
 * Includes direct relations and polymorphic sub-resources.
 * Returns null if no series is found.
 */
const getTvSeriesById = cache(async function getTvSeriesById(id: number, locale: string) {
  const series = await prisma.tvSeries.findUnique({
    where: {tmdbId: id},
    include: {
      genres: {include: {genre: true}},
      networks: {include: {network: true}},
      productionCompanies: {include: {company: true}},
      productionCountries: {include: {country: true}},
      spokenLanguages: {include: {language: true}},
      createdBy: true,
      seasons: {
        include: {
          episodes: {
            orderBy: {episodeNumber: 'asc'},
          },
        },
        orderBy: {seasonNumber: 'asc'},
      },
      nextEpisodeToAir: true,
      lastEpisodeToAir: true,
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
      contentRatings: true,
      altTitles: true,
    },
  });

  if (!series) return null;

  const hasCredits = series.castCredits.length > 0 || series.crewCredits.length > 0;
  if (!hasCredits) {
    await ensureMediaCredits('tv', series.id, id);
    const [castCredits, crewCredits] = await Promise.all([
      prisma.castCredit.findMany({
        where: {tvSeriesId: series.id},
        include: {person: true},
        orderBy: {order: 'asc'},
        take: CAST_TAKE,
      }),
      prisma.crewCredit.findMany({
        where: {tvSeriesId: series.id},
        include: {person: true},
        take: CREW_TAKE,
      }),
    ]);
    series.castCredits = castCredits;
    series.crewCredits = crewCredits;
  }

  // Sub-resources: polymorphic tables (use series.id = DB PK).
  // Translations stay server-side: only iso6391+data are read (by
  // getLocalizedField below) and no client component renders them.
  const [images, videos, externalIds, translations, recommendations, imageGroups] =
    await Promise.all([
      prisma.mediaImage.findMany({
        where: {entityType: 'tv', entityId: series.id},
        orderBy: {voteAverage: 'desc'},
        take: IMAGE_TAKE,
      }),
      prisma.mediaVideo.findMany({
        where: {entityType: 'tv', entityId: series.id},
        take: VIDEO_TAKE,
      }),
      prisma.externalId.findFirst({
        where: {entityType: 'tv', entityId: series.id},
      }),
      prisma.translation.findMany({
        where: {entityType: 'tv', entityId: series.id},
        select: {iso6391: true, data: true},
      }),
      prisma.recommendation.findMany({
        where: {sourceType: 'tv', sourceId: series.id},
        orderBy: {position: 'asc'},
      }),
      prisma.mediaImage.groupBy({
        by: ['imageType'],
        where: {entityType: 'tv', entityId: series.id},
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
    ...series,
    images,
    imageCounts,
    videos,
    externalIds,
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
      name: getLocalizedField(translations, locale, 'name', series.name),
      overview: getLocalizedField(translations, locale, 'overview', series.overview),
      tagline: getLocalizedField(translations, locale, 'tagline', series.tagline),
    },
  };
});

export async function generateMetadata({
  params,
}: TvPageProps): Promise<Metadata> {
  const {locale, id} = await params;
  const seriesId = Number(id);
  if (!Number.isInteger(seriesId)) {
    notFound();
  }
  const series = await getTvSeriesById(seriesId, locale);

  if (!series) {
    const tCommon = await getTranslations({locale, namespace: 'Common'});
    return {title: tCommon('tvSeriesNotFound')};
  }

  const name = series.localized?.name ?? series.name;
  const overview = series.localized?.overview ?? series.overview;

  return {
    title: `${name} | Movie Series Tracker`,
    description: overview?.slice(0, 160) ?? name,
    openGraph: {
      title: name,
      description: overview ?? undefined,
      images: series.backdropPath
        ? [`https://image.tmdb.org/t/p/w1280${series.backdropPath}`]
        : undefined,
    },
  };
}

export default async function TvPage({params}: TvPageProps) {
  const {locale, id} = await params;
  setRequestLocale(locale);

  const seriesId = Number(id);
  if (!Number.isInteger(seriesId)) {
    notFound();
  }

  const series = await getTvSeriesById(seriesId, locale);

  if (!series) {
    notFound();
  }

  const session = await auth();
  const userId = session?.user?.id;
  const isLoggedIn = !!userId;
  let watchedKeys: string[] = [];
  if (userId) {
    try {
      const rows = await prisma.episodeWatch.findMany({
        where: {userId, tvSeriesId: series.id},
        select: {seasonNumber: true, episodeNumber: true},
      });
      watchedKeys = rows.map((r) => `${r.seasonNumber}:${r.episodeNumber}`);
    } catch {
      // P2021 and any other read failure: episode tracking stays dormant
      // (read-only display) instead of breaking the detail page.
      watchedKeys = [];
    }
  }

  return (
    <AnnotationProvider entityType="TV" entityId={series.id}>
      <TvDetail series={series} locale={locale} watchedKeys={watchedKeys} isLoggedIn={isLoggedIn} />
    </AnnotationProvider>
  );
}
