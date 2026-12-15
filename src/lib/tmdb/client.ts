
import { TmdbRateLimiter, globalTmdbRateLimiter } from './rate-limiter';
import type {
  TmdbClientConfig,
  TmdbRetryConfig,
  TmdbMovie,
  TmdbTvSeries,
  TmdbPerson,
  TmdbPersonListItem,
  TmdbPersonCreditsResponse,
  TmdbMultiSearchResult,
  TmdbPaginatedResponse,
  TmdbTrendingResponse,
  TmdbSearchResponse,
  TmdbDiscoverParams,
  TmdbSearchParams,
  TmdbGenre,
  TmdbWatchProviders,
  TmdbWatchProvidersListResponse,
  TmdbAlternativeTitlesResponse,
  TmdbContentRatingsResponse,
  TmdbMovieImagesResponse,
  TmdbTvImagesResponse,
  TmdbPersonImagesResponse,
  TmdbTranslationsResponse,
  TmdbVideosResponse,
  TmdbReleaseDatesResponse,
  TmdbExternalIds,
  TmdbRecommendationsResponse,
  TmdbCreditsResponse,
  TmdbPersonExternalIds,
  TmdbConfigurationResponse,
} from './types';

export class TmdbClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly language: string;
  private readonly region: string;
  private readonly timeout: number;
  private readonly rateLimiter: TmdbRateLimiter;
  private readonly retryConfig: TmdbRetryConfig;

  constructor(
    config: TmdbClientConfig = {},
    retryConfig: Partial<TmdbRetryConfig> = {}
  ) {
    this.apiKey = config.apiKey || process.env.TMDB_API_KEY || '';
    this.baseUrl = config.baseUrl || 'https://api.themoviedb.org/3';
    this.language = config.language || 'en-US';
    this.region = config.region || 'US';
    this.timeout = config.timeout || 30000;

    this.rateLimiter = config.rateLimiter ?? globalTmdbRateLimiter;

    this.retryConfig = {
      maxRetries: retryConfig.maxRetries || 3,
      baseDelay: retryConfig.baseDelay || 1000,
      maxDelay: retryConfig.maxDelay || 10000,
    };
  }

  private async request<T>(
    endpoint: string,
    params: Record<string, string | number | boolean | undefined> = {}
  ): Promise<T> {
    await this.rateLimiter.acquire();

    const baseUrl = this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`;
    const endpointPath = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
    const url = new URL(endpointPath, baseUrl);
    
    if (this.apiKey) {
      url.searchParams.append('api_key', this.apiKey);
    }
    
    // Add default params (params.language overrides this.language if provided)
    url.searchParams.append('language', (params.language as string) || this.language);
    
    // Add optional params (skip language since we already handled it above)
    Object.entries(params).forEach(([key, value]) => {
      if (key !== 'language' && value !== undefined) {
        url.searchParams.append(key, String(value));
      }
    });

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json;charset=utf-8',
          },
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.status === 429) {
          const retryAfter = response.headers.get('Retry-After');
          const waitTime = retryAfter
            ? parseInt(retryAfter, 10) * 1000
            : Math.min(
                this.retryConfig.baseDelay * Math.pow(2, attempt),
                this.retryConfig.maxDelay
              );
          
          await new Promise((resolve) => setTimeout(resolve, waitTime));
          continue;
        }

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`TMDB API error ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        return data as T;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (
          lastError.name === 'AbortError' ||
          !lastError.message.includes('429')
        ) {
          break;
        }

        const waitTime = Math.min(
          this.retryConfig.baseDelay * Math.pow(2, attempt),
          this.retryConfig.maxDelay
        );
        await new Promise((resolve) => setTimeout(resolve, waitTime));
      }
    }

    throw lastError || new Error('Request failed after retries');
  }


  async getPopularMovies(page: number = 1): Promise<TmdbPaginatedResponse<TmdbMovie>> {
    return this.request<TmdbPaginatedResponse<TmdbMovie>>('/movie/popular', {
      page,
    });
  }

  async getTopRatedMovies(page: number = 1): Promise<TmdbPaginatedResponse<TmdbMovie>> {
    return this.request<TmdbPaginatedResponse<TmdbMovie>>('/movie/top_rated', {
      page,
    });
  }

  async getMovieDetails(
    movieId: number,
    appendToResponse?: string
  ): Promise<TmdbMovie> {
    const params: Record<string, string | number> = {};
    if (appendToResponse) {
      params.append_to_response = appendToResponse;
    }
    return this.request<TmdbMovie>(`/movie/${movieId}`, params);
  }

  async getMovieGenres(): Promise<{ genres: TmdbGenre[] }> {
    return this.request<{ genres: TmdbGenre[] }>('/genre/movie/list');
  }


  async getPopularTv(page: number = 1): Promise<TmdbPaginatedResponse<TmdbTvSeries>> {
    return this.request<TmdbPaginatedResponse<TmdbTvSeries>>('/tv/popular', {
      page,
    });
  }

  async getTopRatedTv(page: number = 1): Promise<TmdbPaginatedResponse<TmdbTvSeries>> {
    return this.request<TmdbPaginatedResponse<TmdbTvSeries>>('/tv/top_rated', {
      page,
    });
  }

  async getTvDetails(
    tvId: number,
    appendToResponse?: string
  ): Promise<TmdbTvSeries> {
    const params: Record<string, string | number> = {};
    if (appendToResponse) {
      params.append_to_response = appendToResponse;
    }
    return this.request<TmdbTvSeries>(`/tv/${tvId}`, params);
  }

  async getTvGenres(): Promise<{ genres: TmdbGenre[] }> {
    return this.request<{ genres: TmdbGenre[] }>('/genre/tv/list');
  }

  async getTvSeasonDetails(
    tvId: number,
    seasonNumber: number
  ): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>(
      `/tv/${tvId}/season/${seasonNumber}`
    );
  }


  async getPersonDetails(
    personId: number,
    appendToResponse?: string
  ): Promise<TmdbPerson> {
    const params: Record<string, string | number> = {};
    if (appendToResponse) {
      params.append_to_response = appendToResponse;
    }
    return this.request<TmdbPerson>(`/person/${personId}`, params);
  }

  async getPopularPersons(
    page: number = 1
  ): Promise<TmdbPaginatedResponse<TmdbPersonListItem>> {
    return this.request<TmdbPaginatedResponse<TmdbPersonListItem>>(
      '/person/popular',
      { page }
    );
  }

  async getPersonMovieCredits(
    personId: number
  ): Promise<TmdbPersonCreditsResponse> {
    return this.request<TmdbPersonCreditsResponse>(
      `/person/${personId}/movie_credits`
    );
  }

  async getPersonTvCredits(
    personId: number
  ): Promise<TmdbPersonCreditsResponse> {
    return this.request<TmdbPersonCreditsResponse>(
      `/person/${personId}/tv_credits`
    );
  }


  async searchMovies(
    params: TmdbSearchParams
  ): Promise<TmdbSearchResponse<TmdbMovie>> {
    return this.request<TmdbSearchResponse<TmdbMovie>>('/search/movie', {
      query: params.query,
      page: params.page,
      include_adult: params.include_adult,
      region: params.region,
      year: params.year,
    });
  }

  async searchTv(
    params: TmdbSearchParams
  ): Promise<TmdbSearchResponse<TmdbTvSeries>> {
    return this.request<TmdbSearchResponse<TmdbTvSeries>>('/search/tv', {
      query: params.query,
      page: params.page,
      include_adult: params.include_adult,
      first_air_date_year: params.first_air_date_year,
    });
  }

  async searchPerson(
    params: TmdbSearchParams
  ): Promise<TmdbSearchResponse<TmdbPerson>> {
    return this.request<TmdbSearchResponse<TmdbPerson>>('/search/person', {
      query: params.query,
      page: params.page,
      include_adult: params.include_adult,
    });
  }

  async searchMulti(
    params: TmdbSearchParams
  ): Promise<TmdbSearchResponse<TmdbMultiSearchResult>> {
    return this.request<TmdbSearchResponse<TmdbMultiSearchResult>>('/search/multi', {
      query: params.query,
      page: params.page,
      include_adult: params.include_adult,
    });
  }


  async discoverMovies(
    params: TmdbDiscoverParams = {}
  ): Promise<TmdbPaginatedResponse<TmdbMovie>> {
    return this.request<TmdbPaginatedResponse<TmdbMovie>>('/discover/movie', {
      page: params.page,
      sort_by: params.sort_by,
      include_adult: params.include_adult,
      include_video: params.include_video,
      primary_release_year: params.primary_release_year,
      with_genres: params.with_genres,
      with_keywords: params.with_keywords,
      with_watch_providers: params.with_watch_providers,
      watch_region: params.watch_region,
      with_watch_monetery_types: params.with_watch_monetery_types,
      primary_release_date_gte: params.primary_release_date_gte,
      primary_release_date_lte: params.primary_release_date_lte,
      vote_average_gte: params.vote_average_gte,
      vote_average_lte: params.vote_average_lte,
      with_runtime_gte: params.with_runtime_gte,
      with_runtime_lte: params.with_runtime_lte,
    });
  }

  async discoverTv(
    params: TmdbDiscoverParams = {}
  ): Promise<TmdbPaginatedResponse<TmdbTvSeries>> {
    return this.request<TmdbPaginatedResponse<TmdbTvSeries>>('/discover/tv', {
      page: params.page,
      sort_by: params.sort_by,
      include_adult: params.include_adult,
      with_genres: params.with_genres,
      with_keywords: params.with_keywords,
      with_watch_providers: params.with_watch_providers,
      watch_region: params.watch_region,
      with_watch_monetery_types: params.with_watch_monetery_types,
      first_air_date_gte: params.first_air_date_gte,
      first_air_date_lte: params.first_air_date_lte,
    });
  }


  async getTrending(
    mediaType: 'all' | 'movie' | 'tv' | 'person',
    timeWindow: 'day' | 'week' = 'day',
    page: number = 1
  ): Promise<TmdbTrendingResponse<TmdbMovie | TmdbTvSeries | TmdbPerson>> {
    return this.request<
      TmdbTrendingResponse<TmdbMovie | TmdbTvSeries | TmdbPerson>
    >(`/trending/${mediaType}/${timeWindow}`, {
      page,
    });
  }


  async getMovieWatchProviders(movieId: number): Promise<TmdbWatchProviders> {
    return this.request<TmdbWatchProviders>(`/movie/${movieId}/watch/providers`);
  }

  async getTvWatchProviders(tvId: number): Promise<TmdbWatchProviders> {
    return this.request<TmdbWatchProviders>(`/tv/${tvId}/watch/providers`);
  }

  async getWatchProviderRegions(): Promise<{
    results: Array<{ iso_3166_1: string; english_name: string }>;
  }> {
    return this.request<{
      results: Array<{ iso_3166_1: string; english_name: string }>;
    }>('/watch/providers/regions');
  }

  async getAllWatchProviders(): Promise<TmdbWatchProvidersListResponse> {
    return this.request<TmdbWatchProvidersListResponse>('/watch/providers/movie');
  }


  async getMovieAlternativeTitles(movieId: number): Promise<TmdbAlternativeTitlesResponse> {
    return this.request<TmdbAlternativeTitlesResponse>(`/movie/${movieId}/alternative_titles`);
  }

  async getMovieContentRatings(movieId: number): Promise<TmdbContentRatingsResponse> {
    return this.request<TmdbContentRatingsResponse>(`/movie/${movieId}/release_dates`);
  }

  async getMovieImages(movieId: number): Promise<TmdbMovieImagesResponse> {
    return this.request<TmdbMovieImagesResponse>(`/movie/${movieId}/images`);
  }

  async getMovieTranslations(movieId: number): Promise<TmdbTranslationsResponse> {
    return this.request<TmdbTranslationsResponse>(`/movie/${movieId}/translations`);
  }

  async getMovieVideos(movieId: number): Promise<TmdbVideosResponse> {
    return this.request<TmdbVideosResponse>(`/movie/${movieId}/videos`);
  }

  async getMovieReleaseDates(movieId: number): Promise<TmdbReleaseDatesResponse> {
    return this.request<TmdbReleaseDatesResponse>(`/movie/${movieId}/release_dates`);
  }

  async getMovieExternalIds(movieId: number): Promise<TmdbExternalIds> {
    return this.request<TmdbExternalIds>(`/movie/${movieId}/external_ids`);
  }

  async getMovieRecommendations(movieId: number, page: number = 1): Promise<TmdbRecommendationsResponse> {
    return this.request<TmdbRecommendationsResponse>(`/movie/${movieId}/recommendations`, { page });
  }

  async getMovieSimilar(movieId: number, page: number = 1): Promise<TmdbRecommendationsResponse> {
    return this.request<TmdbRecommendationsResponse>(`/movie/${movieId}/similar`, { page });
  }

  async getMovieCredits(movieId: number): Promise<TmdbCreditsResponse> {
    return this.request<TmdbCreditsResponse>(`/movie/${movieId}/credits`);
  }


  async getTvContentRatings(tvId: number): Promise<TmdbContentRatingsResponse> {
    return this.request<TmdbContentRatingsResponse>(`/tv/${tvId}/content_ratings`);
  }

  async getTvAlternativeTitles(tvId: number): Promise<TmdbAlternativeTitlesResponse> {
    return this.request<TmdbAlternativeTitlesResponse>(`/tv/${tvId}/alternative_titles`);
  }

  async getTvImages(tvId: number): Promise<TmdbTvImagesResponse> {
    return this.request<TmdbTvImagesResponse>(`/tv/${tvId}/images`);
  }

  async getTvTranslations(tvId: number): Promise<TmdbTranslationsResponse> {
    return this.request<TmdbTranslationsResponse>(`/tv/${tvId}/translations`);
  }

  async getTvVideos(tvId: number): Promise<TmdbVideosResponse> {
    return this.request<TmdbVideosResponse>(`/tv/${tvId}/videos`);
  }

  async getTvExternalIds(tvId: number): Promise<TmdbExternalIds> {
    return this.request<TmdbExternalIds>(`/tv/${tvId}/external_ids`);
  }

  async getTvRecommendations(tvId: number, page: number = 1): Promise<TmdbRecommendationsResponse> {
    return this.request<TmdbRecommendationsResponse>(`/tv/${tvId}/recommendations`, { page });
  }

  async getTvCredits(tvId: number): Promise<TmdbCreditsResponse> {
    return this.request<TmdbCreditsResponse>(`/tv/${tvId}/credits`);
  }


  async getPersonExternalIds(personId: number): Promise<TmdbPersonExternalIds> {
    return this.request<TmdbPersonExternalIds>(`/person/${personId}/external_ids`);
  }

  async getPersonImages(personId: number): Promise<TmdbPersonImagesResponse> {
    return this.request<TmdbPersonImagesResponse>(`/person/${personId}/images`);
  }

  async getPersonTranslations(personId: number): Promise<TmdbTranslationsResponse> {
    return this.request<TmdbTranslationsResponse>(`/person/${personId}/translations`);
  }


  async getConfiguration(): Promise<TmdbConfigurationResponse> {
    return this.request<TmdbConfigurationResponse>('/configuration');
  }


  getRateLimitStatus(): { used: number; remaining: number; resetIn: number } {
    return this.rateLimiter.getStatus();
  }

  resetRateLimiter(): void {
    this.rateLimiter.reset();
  }
}

export default TmdbClient;
