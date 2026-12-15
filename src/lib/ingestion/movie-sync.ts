// Uses transaction batching for performance and per-item error handling.

import { TmdbClient } from '../tmdb/client';
import prisma from '../db';
import type { TmdbMovie } from '../tmdb/types';
import type { SyncProgress, SyncResult, SyncError, SyncOptions } from './types';
import { DEFAULT_SYNC_OPTIONS } from './types';

const LOG_PREFIX = '[movie-sync]';
const BATCH_SIZE = 15;


function buildMovieCreateData(tmdbMovie: TmdbMovie) {
  return {
    adult: tmdbMovie.adult,
    backdropPath: tmdbMovie.backdrop_path,
    budget: tmdbMovie.budget,
    homepage: tmdbMovie.homepage,
    imdbId: tmdbMovie.imdb_id,
    originalLanguage: tmdbMovie.original_language,
    originalTitle: tmdbMovie.original_title,
    overview: tmdbMovie.overview,
    popularity: tmdbMovie.popularity,
    posterPath: tmdbMovie.poster_path,
    releaseDate: tmdbMovie.release_date ? new Date(tmdbMovie.release_date) : null,
    revenue: tmdbMovie.revenue,
    runtime: tmdbMovie.runtime,
    status: tmdbMovie.status,
    tagline: tmdbMovie.tagline,
    title: tmdbMovie.title,
    video: tmdbMovie.video,
    voteAverage: tmdbMovie.vote_average,
    voteCount: tmdbMovie.vote_count,
  };
}


async function ensureGenresExist(genres: TmdbMovie['genres']) {
  await Promise.all(
    genres.map((genre) =>
      prisma.genre.upsert({
        where: { id: genre.id },
        create: { id: genre.id, name: genre.name },
        update: { name: genre.name },
      }),
    ),
  );
}

async function ensureProductionCompaniesExist(companies: TmdbMovie['production_companies']) {
  await Promise.all(
    companies.map((company) =>
      prisma.productionCompany.upsert({
        where: { id: company.id },
        create: {
          id: company.id,
          logoPath: company.logo_path ?? '',
          name: company.name,
          originCountry: company.origin_country,
        },
        update: {
          logoPath: company.logo_path ?? '',
          name: company.name,
          originCountry: company.origin_country,
        },
      }),
    ),
  );
}

async function ensureProductionCountriesExist(countries: TmdbMovie['production_countries']) {
  await Promise.all(
    countries.map((country) =>
      prisma.productionCountry.upsert({
        where: { iso31661: country.iso_3166_1 },
        create: { iso31661: country.iso_3166_1, name: country.name },
        update: { name: country.name },
      }),
    ),
  );
}

async function ensureSpokenLanguagesExist(languages: TmdbMovie['spoken_languages']) {
  await Promise.all(
    languages.map((lang) =>
      prisma.spokenLanguage.upsert({
        where: { englishName: lang.english_name },
        create: {
          englishName: lang.english_name,
          iso6391: lang.iso_639_1,
          name: lang.name,
        },
        update: { iso6391: lang.iso_639_1, name: lang.name },
      }),
    ),
  );
}

async function ensureCollectionExists(collection: TmdbMovie['belongs_to_collection']) {
  if (!collection) return null;

  await prisma.collection.upsert({
    where: { id: collection.id },
    create: {
      id: collection.id,
      name: collection.name,
      posterPath: collection.poster_path,
      backdropPath: collection.backdrop_path,
    },
    update: {
      name: collection.name,
      posterPath: collection.poster_path,
      backdropPath: collection.backdrop_path,
    },
  });

  return collection.id;
}


function getValue<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === 'fulfilled' ? result.value : null;
}

/**
 * Fetch all movie sub-resources in parallel and store them.
 * Each sub-resource is stored independently — one failure doesn't block others.
 */
async function syncMovieSubResources(tmdbMovie: TmdbMovie, client: TmdbClient): Promise<void> {
  const [
    altTitlesResult,
    contentRatingsResult,
    imagesResult,
    videosResult,
    externalIdsResult,
    releaseDatesResult,
    recommendationsResult,
    watchProvidersResult,
    translationsResult,
    similarResult,
  ] = await Promise.allSettled([
    client.getMovieAlternativeTitles(tmdbMovie.id),
    client.getMovieContentRatings(tmdbMovie.id),
    client.getMovieImages(tmdbMovie.id),
    client.getMovieVideos(tmdbMovie.id),
    client.getMovieExternalIds(tmdbMovie.id),
    client.getMovieReleaseDates(tmdbMovie.id),
    client.getMovieRecommendations(tmdbMovie.id),
    client.getMovieWatchProviders(tmdbMovie.id),
    client.getMovieTranslations(tmdbMovie.id),
    client.getMovieSimilar(tmdbMovie.id),
  ]);

  const movie = await prisma.movie.findUnique({ where: { tmdbId: tmdbMovie.id } });
  if (!movie) return;

  // Sync credits (cast/crew) — separate from the main transaction
  const { syncMediaCredits } = await import('./media-credit-sync');
  await syncMediaCredits('movie', movie.id, tmdbMovie.id, client);

  await prisma.$transaction(async (tx) => {
    const altTitles = getValue(altTitlesResult);
    if (altTitles?.titles) {
      await tx.movieAlternativeTitle.deleteMany({ where: { movieId: movie.id } });
      if (altTitles.titles.length > 0) {
        const seen = new Set<string>();
        const unique = altTitles.titles.filter((t) => {
          if (!t.iso_3166_1 || seen.has(t.iso_3166_1)) return false;
          seen.add(t.iso_3166_1);
          return true;
        });
        await tx.movieAlternativeTitle.createMany({
          data: unique.map((t) => ({
            movieId: movie.id,
            countryCode: t.iso_3166_1,
            title: t.title,
            type: t.type || null,
          })),
        });
      }
    }

    const contentRatings = getValue(contentRatingsResult);
    if (contentRatings?.results) {
      await tx.movieContentRating.deleteMany({ where: { movieId: movie.id } });
      const ratingData = contentRatings.results
        .filter((r) => r.rating?.trim())
        .map((r) => ({
          movieId: movie.id,
          countryCode: r.iso_3166_1,
          rating: r.rating,
        }));
      const seenRatings = new Set<string>();
      const uniqueRatings = ratingData.filter((r) => {
        if (seenRatings.has(r.countryCode)) return false;
        seenRatings.add(r.countryCode);
        return true;
      });
      if (uniqueRatings.length > 0) {
        await tx.movieContentRating.createMany({ data: uniqueRatings });
      }
    }

    const images = getValue(imagesResult);
    if (images) {
      await tx.mediaImage.deleteMany({ where: { entityType: 'movie', entityId: movie.id } });
      const imageData = [
        ...(images.backdrops || []).slice(0, 20).map((img) => ({
          entityType: 'movie' as const,
          entityId: movie.id,
          filePath: img.file_path,
          aspectRatio: img.aspect_ratio,
          height: img.height,
          width: img.width,
          language: img.iso_639_1,
          voteAverage: img.vote_average,
          voteCount: img.vote_count,
          imageType: 'backdrop' as const,
          fileType: null as string | null,
        })),
        ...(images.posters || []).slice(0, 20).map((img) => ({
          entityType: 'movie' as const,
          entityId: movie.id,
          filePath: img.file_path,
          aspectRatio: img.aspect_ratio,
          height: img.height,
          width: img.width,
          language: img.iso_639_1,
          voteAverage: img.vote_average,
          voteCount: img.vote_count,
          imageType: 'poster' as const,
          fileType: null as string | null,
        })),
      ];
      if (imageData.length > 0) {
        await tx.mediaImage.createMany({ data: imageData });
      }
    }

    const videos = getValue(videosResult);
    if (videos?.results) {
      await tx.mediaVideo.deleteMany({ where: { entityType: 'movie', entityId: movie.id } });
      const videoData = videos.results.slice(0, 20).map((v) => ({
        entityType: 'movie' as const,
        entityId: movie.id,
        key: v.key,
        name: v.name,
        site: v.site,
        type: v.type || null,
        language: v.iso_639_1,
        publishedAt: v.published_at ? new Date(v.published_at) : null,
        official: v.official ?? false,
      }));
      if (videoData.length > 0) {
        await tx.mediaVideo.createMany({ data: videoData });
      }
    }

    const externalIds = getValue(externalIdsResult);
    if (externalIds) {
      await tx.externalId.upsert({
        where: { entityType_entityId: { entityType: 'movie', entityId: movie.id } },
        create: {
          entityType: 'movie',
          entityId: movie.id,
          imdbId: externalIds.imdb_id,
          tvdbId: externalIds.tvdb_id,
          freebaseId: externalIds.freebase_id,
          freebaseMid: externalIds.freebase_mid,
          wikidataId: externalIds.wikidata_id,
          facebookId: externalIds.facebook_id,
          instagramId: externalIds.instagram_id,
          twitterId: externalIds.twitter_id,
          tvrageId: externalIds.tvrage_id,
          tiktokId: externalIds.tiktok_id,
          youtubeId: externalIds.youtube_id,
        },
        update: {
          imdbId: externalIds.imdb_id,
          tvdbId: externalIds.tvdb_id,
          freebaseId: externalIds.freebase_id,
          freebaseMid: externalIds.freebase_mid,
          wikidataId: externalIds.wikidata_id,
          facebookId: externalIds.facebook_id,
          instagramId: externalIds.instagram_id,
          twitterId: externalIds.twitter_id,
          tvrageId: externalIds.tvrage_id,
          tiktokId: externalIds.tiktok_id,
          youtubeId: externalIds.youtube_id,
        },
      });
    }

    const releaseDates = getValue(releaseDatesResult);
    if (releaseDates?.results) {
      await tx.movieReleaseDate.deleteMany({ where: { movieId: movie.id } });
      const rdData = releaseDates.results.flatMap((country) =>
        country.release_dates.map((rd) => ({
          movieId: movie.id,
          countryCode: country.iso_3166_1,
          certification: rd.certification || null,
          releaseDate: rd.release_date,
          type: rd.type,
          descriptors: rd.note || null,
        })),
      );
      if (rdData.length > 0) {
        await tx.movieReleaseDate.createMany({ data: rdData });
      }
    }

    const recommendations = getValue(recommendationsResult);
    if (recommendations?.results) {
      await tx.recommendation.deleteMany({ where: { sourceType: 'movie', sourceId: movie.id } });
      const recData = recommendations.results.slice(0, 20).map((rec, idx) => ({
        sourceType: 'movie' as const,
        sourceId: movie.id,
        targetType: (rec.original_title ? 'movie' : 'tv') as string,
        targetId: rec.id,
        position: idx,
      }));
      if (recData.length > 0) {
        await tx.recommendation.createMany({ data: recData });
      }
    }

    const watchProviders = getValue(watchProvidersResult);
    if (watchProviders?.results) {
      const region = watchProviders.results['US'] || Object.values(watchProviders.results)[0];
      if (region) {
        await tx.movieWatchProvider.deleteMany({ where: { movieId: movie.id } });
        const providerTypes = ['flatrate', 'rent', 'buy', 'ads', 'free'] as const;
        const wpData: Array<{ movieId: number; providerId: number; providerType: string }> = [];

        for (const providerType of providerTypes) {
          const providers = region[providerType] || [];
          for (const p of providers) {
            await tx.watchProvider.upsert({
              where: { providerId: p.provider_id },
              create: {
                providerId: p.provider_id,
                providerName: p.provider_name,
                logoPath: p.logo_path,
                displayPriority: p.display_priority,
              },
              update: {
                providerName: p.provider_name,
                logoPath: p.logo_path,
                displayPriority: p.display_priority,
              },
            });
            wpData.push({
              movieId: movie.id,
              providerId: p.provider_id,
              providerType,
            });
          }
        }
        const seenProviders = new Set<number>();
        const uniqueWp = wpData.filter((d) => {
          if (seenProviders.has(d.providerId)) return false;
          seenProviders.add(d.providerId);
          return true;
        });
        if (uniqueWp.length > 0) {
          await tx.movieWatchProvider.createMany({ data: uniqueWp });
        }
      }
    }

    const translations = getValue(translationsResult);
    if (translations?.translations) {
      await tx.translation.deleteMany({ where: { entityType: 'movie', entityId: movie.id } });
      const trData = translations.translations.map((t) => ({
        entityType: 'movie' as const,
        entityId: movie.id,
        iso6391: t.iso_639_1,
        iso31661: t.iso_3166_1,
        name: t.name,
        englishName: t.english_name || null,
        data: t.data ? JSON.stringify(t.data) : null,
      }));
      if (trData.length > 0) {
        await tx.translation.createMany({ data: trData });
      }
    }

    const similar = getValue(similarResult);
    if (similar?.results) {
      await tx.recommendation.deleteMany({
        where: { sourceType: 'movie_similar', sourceId: movie.id },
      });
      const simData = similar.results.slice(0, 20).map((rec, idx) => ({
        sourceType: 'movie_similar' as const,
        sourceId: movie.id,
        targetType: 'movie' as string,
        targetId: rec.id,
        position: idx,
      }));
      if (simData.length > 0) {
        await tx.recommendation.createMany({ data: simData });
      }
    }
  });
}


async function upsertMovie(tmdbMovie: TmdbMovie, client: TmdbClient): Promise<void> {
  // Ensure all parent reference rows exist first
  await Promise.all([
    ensureGenresExist(tmdbMovie.genres),
    ensureProductionCompaniesExist(tmdbMovie.production_companies),
    ensureProductionCountriesExist(tmdbMovie.production_countries),
    ensureSpokenLanguagesExist(tmdbMovie.spoken_languages),
  ]);

  const collectionId = await ensureCollectionExists(tmdbMovie.belongs_to_collection);

  await prisma.$transaction(async (tx) => {
    const movie = await tx.movie.upsert({
      where: { tmdbId: tmdbMovie.id },
      create: {
        tmdbId: tmdbMovie.id,
        ...buildMovieCreateData(tmdbMovie),
        collectionId,
        lastFetchedAt: new Date(),
      },
      update: {
        ...buildMovieCreateData(tmdbMovie),
        collectionId,
        lastFetchedAt: new Date(),
      },
    });

    await Promise.all([
      tx.movieGenre.deleteMany({ where: { movieId: movie.id } }),
      tx.movieProductionCompany.deleteMany({ where: { movieId: movie.id } }),
      tx.movieProductionCountry.deleteMany({ where: { movieId: movie.id } }),
      tx.movieSpokenLanguage.deleteMany({ where: { movieId: movie.id } }),
    ]);

    if (tmdbMovie.genres.length > 0) {
      await tx.movieGenre.createMany({
        data: tmdbMovie.genres.map((g) => ({
          movieId: movie.id,
          genreId: g.id,
        })),
      });
    }

    if (tmdbMovie.production_companies.length > 0) {
      await tx.movieProductionCompany.createMany({
        data: tmdbMovie.production_companies.map((c) => ({
          movieId: movie.id,
          companyId: c.id,
        })),
      });
    }

    if (tmdbMovie.production_countries.length > 0) {
      await tx.movieProductionCountry.createMany({
        data: tmdbMovie.production_countries.map((c) => ({
          movieId: movie.id,
          iso31661: c.iso_3166_1,
        })),
      });
    }

    if (tmdbMovie.spoken_languages.length > 0) {
      await tx.movieSpokenLanguage.createMany({
        data: tmdbMovie.spoken_languages.map((l) => ({
          movieId: movie.id,
          englishName: l.english_name,
        })),
      });
    }
  });

  await syncMovieSubResources(tmdbMovie, client);
}


async function fetchMovieIds(
  client: TmdbClient,
  listType: 'popular' | 'top_rated',
  pages: number,
  shouldStop?: () => Promise<boolean>,
): Promise<number[]> {
  const ids: number[] = [];
  const fetcher =
    listType === 'popular'
      ? (p: number) => client.getPopularMovies(p)
      : (p: number) => client.getTopRatedMovies(p);

  for (let page = 1; page <= pages; page++) {
    if (shouldStop && (await shouldStop())) break;
    const response = await fetcher(page);
    for (const movie of response.results) {
      ids.push(movie.id);
    }
  }

  return ids;
}


async function syncBatch(
  movieIds: number[],
  client: TmdbClient,
  onProgress: (processed: number) => void,
  errors: SyncError[],
  shouldStop?: () => Promise<boolean>,
): Promise<{ processed: number; stopped: boolean }> {
  // Process in sub-batches to avoid overwhelming the API
  const subBatches = chunk(movieIds, BATCH_SIZE);
  let processed = 0;

  for (const subBatch of subBatches) {
    if (shouldStop && (await shouldStop())) {
      return { processed, stopped: true };
    }

    const details = await Promise.allSettled(subBatch.map((id) => client.getMovieDetails(id)));

    const validMovies: TmdbMovie[] = [];
    for (let i = 0; i < details.length; i++) {
      const result = details[i];
      if (result.status === 'fulfilled') {
        validMovies.push(result.value);
      } else {
        errors.push({
          tmdbId: subBatch[i],
          entity: 'movie',
          message: result.reason instanceof Error ? result.reason.message : String(result.reason),
          timestamp: new Date(),
        });
      }
    }

    for (const movie of validMovies) {
      try {
        await upsertMovie(movie, client);
      } catch (err) {
        errors.push({
          tmdbId: movie.id,
          entity: 'movie',
          message: err instanceof Error ? err.message : String(err),
          timestamp: new Date(),
        });
      }
    }

    processed += subBatch.length;
    onProgress(processed);
  }

  return { processed, stopped: false };
}


function chunk<T>(arr: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}


export async function syncMovies(options: Partial<SyncOptions> = {}): Promise<SyncResult> {
  const opts: SyncOptions = { ...DEFAULT_SYNC_OPTIONS, ...options };
  const client = new TmdbClient({ language: opts.language });
  const errors: SyncError[] = [];
  const startTime = Date.now();

  console.log(`${LOG_PREFIX} Starting movie sync (fullSync=${opts.fullSync})`);

  console.log(`${LOG_PREFIX} Fetching popular movies (pages 1-5)...`);
  const popularIds = await fetchMovieIds(client, 'popular', 5, opts.shouldStop);

  console.log(`${LOG_PREFIX} Fetching top-rated movies (pages 1-5)...`);
  const topRatedIds = await fetchMovieIds(client, 'top_rated', 5, opts.shouldStop);

  const allIds = [...new Set([...popularIds, ...topRatedIds])];
  console.log(
    `${LOG_PREFIX} Collected ${allIds.length} unique movie IDs (popular=${popularIds.length}, topRated=${topRatedIds.length})`,
  );

  const movieIds = opts.limit > 0 ? allIds.slice(0, opts.limit) : allIds;
  const total = movieIds.length;

  console.log(`${LOG_PREFIX} Will process ${total} movies`);

  const progress: SyncProgress = {
    current: 0,
    total,
    entity: 'movie',
    status: 'running',
  };

  const onProgress = (processed: number) => {
    progress.current = processed;
    console.log(
      `${LOG_PREFIX} Progress: ${progress.current}/${progress.total} movies (${Math.round((progress.current / progress.total) * 100)}%)`,
    );
  };

  try {
    const result = await syncBatch(movieIds, client, onProgress, errors, opts.shouldStop);
    progress.status = result.stopped ? 'cancelled' : 'completed';
  } catch (err) {
    progress.status = 'failed';
    console.error(`${LOG_PREFIX} Sync failed:`, err);
  }

  const duration = Date.now() - startTime;
  const cancelled = progress.status === 'cancelled';
  const success = !cancelled && errors.length === 0 && progress.status === 'completed';

  console.log(
    `${LOG_PREFIX} Sync ${cancelled ? 'cancelled' : 'complete'}: ${progress.current}/${movieIds.length} movies in ${duration}ms (${errors.length} errors)`,
  );

  return { success, cancelled, errors, duration, moviesProcessed: progress.current };
}


export async function syncMoviesIncremental(): Promise<SyncResult> {
  return syncMovies({ fullSync: false });
}


/**
 * Fetch a single movie from TMDB and upsert it with all nested data.
 * Used for on-demand fetch when a user clicks on a movie not yet in the DB.
 * Returns the upserted movie's internal DB ID, or null on failure.
 */
export async function fetchAndUpsertMovie(tmdbId: number): Promise<number | null> {
  const client = new TmdbClient({ language: 'en-US' });

  try {
    const tmdbMovie = await client.getMovieDetails(tmdbId, 'keywords,external_ids');
    if (!tmdbMovie) return null;

    await upsertMovie(tmdbMovie, client);

    const movie = await prisma.movie.findUnique({ where: { tmdbId } });
    return movie?.id ?? null;
  } catch (error) {
    console.error(`${LOG_PREFIX} On-demand fetch failed for movie ${tmdbId}:`, error);
    return null;
  }
}
