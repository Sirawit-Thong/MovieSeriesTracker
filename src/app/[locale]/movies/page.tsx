import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import {
  getMoviesList,
  getAllGenres,
  getAllCountries,
  parseListSort,
  parseListYear,
  parseListMinRating,
} from '@/lib/db/media-queries';
import { resolveLocalizedTitles } from '@/lib/db/resolve-localized-titles';
import MediaCard from '@/components/media/MediaCard';
import MediaFilterBar from '@/components/media/MediaFilterBar';
import CountryFilterRestore from '@/components/media/CountryFilterRestore';

export const dynamic = 'force-dynamic';

export default async function MoviesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    page?: string;
    genre?: string;
    country?: string | string[];
    collection?: string;
    sort?: string;
    year?: string;
    minRating?: string;
  }>;
}) {
  const { locale } = await params;
  const { page, genre, country, collection, sort, year, minRating } = await searchParams;
  setRequestLocale(locale);

  const tNav = await getTranslations({ locale, namespace: 'Navigation' });
  const tCommon = await getTranslations({ locale, namespace: 'Common' });
  const tMovies = await getTranslations({ locale, namespace: 'Movies' });

  const pageSize = 24;
  const currentPage = Math.min(Math.max(1, Number(page) || 1), 500);
  const offset = (currentPage - 1) * pageSize;
  const genreId = genre ? Number(genre) : undefined;
  const collectionId = collection ? Number(collection) : undefined;
  const countryCodes = country ? (Array.isArray(country) ? country : [country]) : undefined;
  const listSort = parseListSort(sort);
  const listYear = parseListYear(year);
  const listMinRating = parseListMinRating(minRating);

  const [{ items, total }, genres, countries] = await Promise.all([
    getMoviesList(pageSize, offset, genreId, countryCodes, collectionId, {
      sort: listSort,
      year: listYear,
      minRating: listMinRating,
    }),
    getAllGenres(),
    getAllCountries(),
  ]);
  const totalPages = Math.ceil(total / pageSize);
  const activeGenre = genreId ? genres.find((g) => g.id === genreId) : null;

  const localizedTitles = await resolveLocalizedTitles(
    locale,
    items.map((m) => ({ id: m.id, tmdbId: m.tmdbId, type: 'movie' as const, title: m.title })),
    { filterTranslationsByLocale: true },
  );

  const basePath = `/${locale}/movies`;

  const buildPageUrl = (p: number) => {
    const params = new URLSearchParams();
    if (p > 1) params.set('page', String(p));
    if (genreId) params.set('genre', String(genreId));
    if (collectionId) params.set('collection', String(collectionId));
    countryCodes?.forEach((c) => params.append('country', c));
    if (listSort !== 'popularity') params.set('sort', listSort);
    if (listYear != null) params.set('year', String(listYear));
    if (listMinRating != null) params.set('minRating', String(listMinRating));
    const qs = params.toString();
    return `${basePath}${qs ? `?${qs}` : ''}`;
  };
  const filterSuffix = [
    collectionId ? `&collection=${collectionId}` : '',
    ...(countryCodes?.map((c) => `&country=${c}`) ?? []),
    listSort !== 'popularity' ? `&sort=${listSort}` : '',
    listYear != null ? `&year=${listYear}` : '',
    listMinRating != null ? `&minRating=${listMinRating}` : '',
  ].join('');
  const hasActiveListFilters = Boolean(
    activeGenre ||
    collectionId ||
    countryCodes?.length ||
    listYear != null ||
    listMinRating != null,
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] max-w-7xl mx-auto px-4 py-6 md:px-6 md:py-8 lg:px-8">
      <CountryFilterRestore />
      <h1 className="text-3xl font-bold text-white mb-2">
        {activeGenre ? activeGenre.name : tNav('movies')}
      </h1>
      <p className="text-foreground/50 mb-6">
        {total} {tNav('movies').toLowerCase()}
        {hasActiveListFilters && (
          <a href={basePath} className="ml-3 text-primary hover:underline text-sm">
            ✕ {tCommon('clearFilters')}
          </a>
        )}
      </p>

      <div className="lg:flex lg:items-start lg:gap-8">
        <aside className="mb-4 lg:sticky lg:top-24 lg:mb-0 lg:w-72 lg:shrink-0">
          <div className="hidden lg:mb-5 lg:block">
            <div className="flex flex-wrap gap-2">
              <a
                href={basePath}
                className={`px-3 py-1.5 text-sm rounded-full border transition-colors ${
                  !genreId
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface border-border text-foreground/70 hover:text-white hover:bg-surface-hover'
                }`}
              >
                {tNav('movies')}
              </a>
              {genres.map((g) => (
                <a
                  key={g.id}
                  href={`${basePath}?genre=${g.id}${filterSuffix}`}
                  className={`px-3 py-1.5 text-sm rounded-full border transition-colors ${
                    genreId === g.id
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface border-border text-foreground/70 hover:text-white hover:bg-surface-hover'
                  }`}
                >
                  {g.name}
                </a>
              ))}
            </div>
          </div>
          <MediaFilterBar countries={countries} basePath={basePath} />
        </aside>
        <div className="min-w-0 flex-1">
          <div className="scrollbar-hide mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            <a
              href={basePath}
              className={`px-3 py-1.5 text-sm rounded-full border transition-colors ${
                !genreId
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface border-border text-foreground/70 hover:text-white hover:bg-surface-hover'
              }`}
            >
              {tNav('movies')}
            </a>
            {genres.map((g) => (
              <a
                key={g.id}
                href={`${basePath}?genre=${g.id}${filterSuffix}`}
                className={`px-3 py-1.5 text-sm rounded-full border transition-colors ${
                  genreId === g.id
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface border-border text-foreground/70 hover:text-white hover:bg-surface-hover'
                }`}
              >
                {g.name}
              </a>
            ))}
          </div>

          {items.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-xl text-foreground/70">{tMovies('noResults')}</p>
              {hasActiveListFilters && (
                <a
                  href={basePath}
                  className="text-primary hover:underline text-sm mt-2 inline-block"
                >
                  {tCommon('clearFilters')}
                </a>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
                {items.map((movie, index) => (
                  <MediaCard
                    key={movie.id}
                    tmdbId={movie.tmdbId}
                    title={localizedTitles[`movie:${movie.tmdbId}`] || movie.title}
                    posterPath={movie.posterPath}
                    voteAverage={movie.voteAverage}
                    type="movie"
                    releaseDate={movie.releaseDate}
                    countryCodes={movie.productionCountries.map((c) => c.iso31661)}
                    priority={index < 6}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center gap-2 mt-8">
                  {currentPage > 1 && (
                    <a
                      href={buildPageUrl(currentPage - 1)}
                      className="px-4 py-2 bg-surface border border-border rounded-lg text-sm text-foreground/70 hover:text-white hover:bg-surface-hover transition-colors"
                    >
                      {tCommon('previous')}
                    </a>
                  )}
                  <span className="px-4 py-2 text-sm text-foreground/50">
                    {tCommon('pageOf', { current: currentPage, total: totalPages })}
                  </span>
                  {currentPage < totalPages && (
                    <a
                      href={buildPageUrl(currentPage + 1)}
                      className="px-4 py-2 bg-surface border border-border rounded-lg text-sm text-foreground/70 hover:text-white hover:bg-surface-hover transition-colors"
                    >
                      {tCommon('next')}
                    </a>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
