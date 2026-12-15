import {unstable_cache} from 'next/cache';
import {setRequestLocale} from 'next-intl/server';
import {useTranslations} from 'next-intl';
import {Link} from '@/i18n/navigation';
import MediaSection from '@/components/media/MediaSection';
import {resolveLocalizedTitles} from '@/lib/db/resolve-localized-titles';
import {
  getTrendingMovies,
  getTrendingTvSeries,
  getPopularMovies,
  getPopularTvSeries,
  getTopRatedMovies,
  getTopRatedTvSeries,
  type MediaItem,
} from '@/lib/db/media-queries';

const SECTION_LIMIT = 20;

export const dynamic = 'force-dynamic';

function toMediaItem(tv: {id: number; tmdbId: number; name: string; posterPath: string | null; backdropPath: string | null; voteAverage: number | null; overview: string | null; firstAirDate: string | null}): MediaItem {
  return {
    id: tv.id,
    tmdbId: tv.tmdbId,
    title: tv.name,
    posterPath: tv.posterPath,
    backdropPath: tv.backdropPath,
    voteAverage: tv.voteAverage,
    overview: tv.overview,
    releaseDate: tv.firstAirDate,
  };
}

function toMovieMediaItem(
  m: Awaited<ReturnType<typeof getTrendingMovies>>[number],
): MediaItem {
  return {
    id: m.id,
    tmdbId: m.tmdbId,
    title: m.title,
    posterPath: m.posterPath,
    voteAverage: m.voteAverage,
    // ISO string so the cached payload stays plain serializable data.
    releaseDate: m.releaseDate ? m.releaseDate.toISOString() : null,
  };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;
  setRequestLocale(locale);

  // The page itself stays force-dynamic (no DB available to prerender ISR
  // at build time); the homepage data unit is cached for 1h instead.
  // Popular is fetched separately (voteCount-ranked, Trending ids excluded
  // — see media-queries.ts).
  const getCachedHomepageData = unstable_cache(
    async () => {
      const [trendingMovies, trendingTv, topRatedMovies, topRatedTv] =
        await Promise.all([
          getTrendingMovies(SECTION_LIMIT),
          getTrendingTvSeries(SECTION_LIMIT),
          getTopRatedMovies(SECTION_LIMIT),
          getTopRatedTvSeries(SECTION_LIMIT),
        ]);

      const [popularMovies, popularTv] = await Promise.all([
        getPopularMovies(SECTION_LIMIT, trendingMovies.map((m) => m.tmdbId)),
        getPopularTvSeries(SECTION_LIMIT, trendingTv.map((t) => t.tmdbId)),
      ]);

      // Passing DB ids + base titles lets the resolver skip its
      // tmdbId→DB-id re-lookups for every item.
      const allItems = [
        ...trendingMovies.map((m) => ({
          id: m.id,
          tmdbId: m.tmdbId,
          title: m.title,
          type: 'movie' as const,
        })),
        ...trendingTv.map((t) => ({
          id: t.id,
          tmdbId: t.tmdbId,
          name: t.name,
          type: 'tv' as const,
        })),
        ...topRatedMovies.map((m) => ({
          id: m.id,
          tmdbId: m.tmdbId,
          title: m.title,
          type: 'movie' as const,
        })),
        ...topRatedTv.map((t) => ({
          id: t.id,
          tmdbId: t.tmdbId,
          name: t.name,
          type: 'tv' as const,
        })),
        ...popularMovies.map((m) => ({
          id: m.id,
          tmdbId: m.tmdbId,
          title: m.title,
          type: 'movie' as const,
        })),
        ...popularTv.map((t) => ({
          id: t.id,
          tmdbId: t.tmdbId,
          name: t.name,
          type: 'tv' as const,
        })),
      ];
      const localizedTitles = await resolveLocalizedTitles(locale, allItems, {
        filterTranslationsByLocale: true,
      });

      return {
        trendingMovies: trendingMovies.map(toMovieMediaItem),
        trendingTv: trendingTv.map(toMediaItem),
        popularMovies: popularMovies.map(toMovieMediaItem),
        popularTv: popularTv.map(toMediaItem),
        topRatedMovies: topRatedMovies.map(toMovieMediaItem),
        topRatedTv: topRatedTv.map(toMediaItem),
        localizedTitles,
      };
    },
    ['homepage-data', locale, String(SECTION_LIMIT)],
    {revalidate: 3600},
  );
  const data = await getCachedHomepageData();

  return (
    <HomePageContent
      trendingMovies={data.trendingMovies}
      trendingTv={data.trendingTv}
      popularMovies={data.popularMovies}
      popularTv={data.popularTv}
      topRatedMovies={data.topRatedMovies}
      topRatedTv={data.topRatedTv}
      localizedTitles={data.localizedTitles}
    />
  );
}

type HomePageContentProps = {
  trendingMovies: MediaItem[];
  trendingTv: MediaItem[];
  popularMovies: MediaItem[];
  popularTv: MediaItem[];
  topRatedMovies: MediaItem[];
  topRatedTv: MediaItem[];
  localizedTitles: Record<string, string>;
};

function HomePageContent({
  trendingMovies,
  trendingTv,
  popularMovies,
  popularTv,
  topRatedMovies,
  topRatedTv,
  localizedTitles,
}: HomePageContentProps) {
  const t = useTranslations('Home');
  const tNav = useTranslations('Navigation');

  return (
    <div className="min-h-[calc(100vh-3.5rem)] md:min-h-[calc(100vh-4rem)]">
      {/* Hero Section */}
      <section className="relative flex flex-col items-center justify-center py-14 md:py-24 px-4 text-center">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />
        <h1 className="text-3xl md:text-6xl font-bold tracking-tight mb-3 md:mb-4 bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">
          {t('title')}
        </h1>
        <p className="text-base md:text-xl text-foreground/60 max-w-2xl mb-6 md:mb-8">
          {t('subtitle')}
        </p>
        <div className="flex gap-3 md:gap-4">
          <Link
            href="/movies"
            className="px-5 md:px-6 py-2.5 md:py-3 bg-primary hover:bg-primary-hover text-white text-sm md:text-base font-medium rounded-lg transition-colors"
          >
            {tNav('movies')}
          </Link>
          <Link
            href="/tv-series"
            className="px-5 md:px-6 py-2.5 md:py-3 bg-surface hover:bg-surface-hover text-foreground text-sm md:text-base font-medium rounded-lg border border-border transition-colors"
          >
            {tNav('tvSeries')}
          </Link>
        </div>
      </section>

      {/* Trending Movies — horizontal scroll */}
      <MediaSection
        title={t('trendingMovies')}
        items={trendingMovies}
        type="movie"
        horizontal
        localizedTitles={localizedTitles}
        priority
      />

      {/* Trending TV Series — horizontal scroll */}
      <MediaSection
        title={t('trendingTv')}
        items={trendingTv}
        type="tv"
        horizontal
        localizedTitles={localizedTitles}
      />

      {/* Popular Movies — horizontal scroll */}
      <MediaSection
        title={t('popularMovies')}
        items={popularMovies}
        type="movie"
        horizontal
        localizedTitles={localizedTitles}
      />

      {/* Popular TV Series — horizontal scroll */}
      <MediaSection
        title={t('popularTv')}
        items={popularTv}
        type="tv"
        horizontal
        localizedTitles={localizedTitles}
      />

      {/* Top Rated Movies — grid */}
      <MediaSection
        title={t('topRatedMovies')}
        items={topRatedMovies}
        type="movie"
        localizedTitles={localizedTitles}
      />

      {/* Top Rated TV Series — grid */}
      <MediaSection
        title={t('topRatedTv')}
        items={topRatedTv}
        type="tv"
        localizedTitles={localizedTitles}
      />
    </div>
  );
}
