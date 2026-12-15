import {prisma} from '@/lib/db';
import {getLocalizedField} from '@/lib/ingestion/translation-sync';

type MediaItem = {
  /** DB id when the caller already fetched the row; enables the fast path below. */
  id?: number;
  tmdbId: number;
  type: 'movie' | 'tv';
  /** Base title (movie) / name (tv) used as fallback when no DB lookup is needed. */
  title?: string;
  name?: string;
};

/**
 * Batch-resolve localized titles for a list of media items.
 * Returns a map of `type:tmdbId` → localized title (e.g. `movie:100`).
 * Keyed by type+tmdbId because movie and TV share the tmdbId space.
 * Falls back to the base English title if no translation exists.
 *
 * Items carrying both `id` and a base title/name skip the tmdbId→DB-id
 * re-lookup; items without them keep the lookup path unchanged.
 * `options.filterTranslationsByLocale` restricts the translation fetch to
 * iso6391 in [locale, 'en'] — the only locales `getLocalizedField` ever
 * reads (locale, then en, then fallback) and the only ones ingest stores.
 */
export async function resolveLocalizedTitles(
  locale: string,
  items: MediaItem[],
  options?: {filterTranslationsByLocale?: boolean},
): Promise<Record<string, string>> {
  if (items.length === 0) return {};

  // Dedupe by type:tmdbId (first occurrence wins) so repeated items cost once.
  const deduped: MediaItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const key = `${item.type}:${item.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  const movieItems = deduped.filter((i) => i.type === 'movie');
  const tvItems = deduped.filter((i) => i.type === 'tv');

  // Fast path: caller supplied DB id + base title, no re-lookup needed.
  const movies: Array<{id: number; tmdbId: number; title: string}> = [];
  const movieLookupTmdbIds: number[] = [];
  for (const item of movieItems) {
    const fallback = item.title ?? item.name;
    if (item.id !== undefined && fallback !== undefined) {
      movies.push({id: item.id, tmdbId: item.tmdbId, title: fallback});
    } else {
      movieLookupTmdbIds.push(item.tmdbId);
    }
  }

  const tvSeries: Array<{id: number; tmdbId: number; name: string}> = [];
  const tvLookupTmdbIds: number[] = [];
  for (const item of tvItems) {
    const fallback = item.name ?? item.title;
    if (item.id !== undefined && fallback !== undefined) {
      tvSeries.push({id: item.id, tmdbId: item.tmdbId, name: fallback});
    } else {
      tvLookupTmdbIds.push(item.tmdbId);
    }
  }

  // Batch fetch only the records still missing a DB id / base title
  const [fetchedMovies, fetchedTvSeries] = await Promise.all([
    movieLookupTmdbIds.length > 0
      ? prisma.movie.findMany({
          where: {tmdbId: {in: movieLookupTmdbIds}},
          select: {id: true, tmdbId: true, title: true},
        })
      : [],
    tvLookupTmdbIds.length > 0
      ? prisma.tvSeries.findMany({
          where: {tmdbId: {in: tvLookupTmdbIds}},
          select: {id: true, tmdbId: true, name: true},
        })
      : [],
  ]);
  movies.push(...fetchedMovies);
  tvSeries.push(...fetchedTvSeries);

  // Batch fetch translations for all found records
  const movieDbIds = movies.map((m) => m.id);
  const tvDbIds = tvSeries.map((t) => t.id);
  const translationLocales = options?.filterTranslationsByLocale
    ? [...new Set([locale, 'en'])]
    : undefined;
  const translationSelect = {entityId: true, iso6391: true, data: true} as const;

  const [movieTranslations, tvTranslations] = await Promise.all([
    movieDbIds.length > 0
      ? prisma.translation.findMany({
          where: {
            entityType: 'movie',
            entityId: {in: movieDbIds},
            ...(translationLocales ? {iso6391: {in: translationLocales}} : {}),
          },
          select: translationSelect,
        })
      : [],
    tvDbIds.length > 0
      ? prisma.translation.findMany({
          where: {
            entityType: 'tv',
            entityId: {in: tvDbIds},
            ...(translationLocales ? {iso6391: {in: translationLocales}} : {}),
          },
          select: translationSelect,
        })
      : [],
  ]);

  // Group translations by entityId
  const movieTransByEntity = new Map<number, typeof movieTranslations>();
  for (const t of movieTranslations) {
    const existing = movieTransByEntity.get(t.entityId) || [];
    existing.push(t);
    movieTransByEntity.set(t.entityId, existing);
  }
  const tvTransByEntity = new Map<number, typeof tvTranslations>();
  for (const t of tvTranslations) {
    const existing = tvTransByEntity.get(t.entityId) || [];
    existing.push(t);
    tvTransByEntity.set(t.entityId, existing);
  }

  // Resolve localized titles
  const titles: Record<string, string> = {};

  for (const movie of movies) {
    const trans = movieTransByEntity.get(movie.id) || [];
    titles[`movie:${movie.tmdbId}`] =
      getLocalizedField(trans, locale, 'name', movie.title) ?? movie.title;
  }

  for (const tv of tvSeries) {
    const trans = tvTransByEntity.get(tv.id) || [];
    titles[`tv:${tv.tmdbId}`] =
      getLocalizedField(trans, locale, 'name', tv.name) ?? tv.name;
  }

  return titles;
}
