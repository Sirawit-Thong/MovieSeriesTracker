
export type {
  TmdbGenre,
  TmdbKeyword,
  TmdbProductionCompany,
  TmdbProductionCountry,
  TmdbSpokenLanguage,
  TmdbCollection,
  TmdbWatchProvider,
  TmdbWatchProviders,
  TmdbMovie,
  TmdbTvCreatedBy,
  TmdbTvNetwork,
  TmdbTvSeason,
  TmdbTvEpisode,
  TmdbTvSeries,
  TmdbPerson,
  TmdbPersonListItem,
  TmdbPersonCreditsResponse,
  TmdbCastCredit,
  TmdbCrewCredit,
  TmdbPaginatedResponse,
  TmdbTrendingResponse,
  TmdbSearchResponse,
  TmdbMultiSearchResult,
  TmdbDiscoverParams,
  TmdbSearchParams,
  TmdbTrendingParams,
  TmdbClientConfig,
  TmdbRateLimitConfig,
  TmdbRetryConfig,
} from './types';

export { TmdbClient } from './client';
export type { default as TmdbClientDefault } from './client';

export { TmdbRateLimiter } from './rate-limiter';
export type { default as TmdbRateLimiterDefault } from './rate-limiter';

// Explicit imports for use within this module (re-exports don't bring names into scope)
import type { TmdbClientConfig } from './types';
import { TmdbClient } from './client';

export const tmdb = {
  createClient: (config?: TmdbClientConfig) => {
    return new TmdbClient(config);
  },

  client: new TmdbClient(),

  baseUrl: 'https://api.themoviedb.org/3',

  imageUrl: 'https://image.tmdb.org/t/p',

  getImageUrl: (path: string | null, size: string = 'w500'): string | null => {
    if (!path) return null;
    return `https://image.tmdb.org/t/p/${size}${path}`;
  },

  getPosterUrl: (path: string | null, size: string = 'w500'): string | null => {
    if (!path) return null;
    return `https://image.tmdb.org/t/p/${size}${path}`;
  },

  getBackdropUrl: (path: string | null, size: string = 'w1280'): string | null => {
    if (!path) return null;
    return `https://image.tmdb.org/t/p/${size}${path}`;
  },

  getProfileUrl: (path: string | null, size: string = 'w185'): string | null => {
    if (!path) return null;
    return `https://image.tmdb.org/t/p/${size}${path}`;
  },

  getLogoUrl: (path: string | null, size: string = 'w45'): string | null => {
    if (!path) return null;
    return `https://image.tmdb.org/t/p/${size}${path}`;
  },
};

export default tmdb;
