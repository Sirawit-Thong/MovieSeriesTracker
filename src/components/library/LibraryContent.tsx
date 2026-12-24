'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/navigation';
import { Link } from '@/i18n/navigation';
import { useSession } from 'next-auth/react';
import LibraryFilterBar, {
  type FilterType,
  type LibrarySortBy,
  type ViewMode,
} from '@/components/library/LibraryFilterBar';
import { getDisplayName } from '@/lib/i18n/country-names';
import TmdbImage from '@/components/ui/TmdbImage';

const PAGE_SIZE = 50;

const TMDB_IMG = 'https://image.tmdb.org/t/p';

type LibraryItem = {
  id: number;
  entityType: string;
  entityId: number;
  watchStatus: string | null;
  personalRating: number | null;
  currentEpisode: number | null;
  totalEpisodes: number | null;
  notes: string | null;
  watchDate: string | null;
  createdAt?: string;
  updatedAt: string;
  source?: 'annotation' | 'watchlist';
  localizedTitle?: string;
  movie: {
    id: number;
    title: string;
    posterPath: string | null;
    voteAverage: number | null;
    overview: string | null;
    releaseDate: string | null;
    tmdbId: number;
    productionCountries: Array<{ iso31661: string }>;
    genres?: Array<{ genreId: number }>;
  } | null;
  tvSeries: {
    id: number;
    name: string;
    posterPath: string | null;
    voteAverage: number | null;
    overview: string | null;
    firstAirDate: string | null;
    numberOfSeasons: number | null;
    numberOfEpisodes: number | null;
    tmdbId: number;
    productionCountries: Array<{ iso31661: string }>;
    genres?: Array<{ genreId: number }>;
  } | null;
};

type LibraryStats = {
  total: number;
  byStatus: { WATCHED: number; WATCHING: number; WANT_TO_WATCH: number; DROPPED: number };
  byType: { MOVIE: number; TV: number };
  meanPersonalRating: number | null;
  episodesWatched: number;
  genres: Array<{ id: number; name: string; count: number }>;
  years: number[];
};

type TmdbSearchResponse = {
  movies: Array<{
    id: number;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    voteAverage: number | null;
    releaseDate: string | null;
    source: string;
  }>;
  tvSeries: Array<{
    id: number;
    tmdbId: number;
    name: string;
    posterPath: string | null;
    voteAverage: number | null;
    firstAirDate: string | null;
    source: string;
  }>;
  persons: Array<{ id: number; tmdbId: number; name: string }>;
};

const STATUS_COLORS: Record<string, string> = {
  WATCHED: 'bg-green-400/20 text-green-400',
  WATCHING: 'bg-blue-400/20 text-blue-400',
  WANT_TO_WATCH: 'bg-yellow-400/20 text-yellow-400',
  DROPPED: 'bg-red-400/20 text-red-400',
};

export default function LibraryContent({ locale }: { locale: string }) {
  const t = useTranslations('Library');
  const tAnnotation = useTranslations('annotation');
  const tCommon = useTranslations('Common');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  // URL is the shareable source of truth at mount; later changes are written
  // back by the sync effect below (back/forward re-init is not handled in v1).
  const initialTypeParam = searchParams.get('entityType');
  const initialFilterType: FilterType =
    initialTypeParam === 'MOVIE' || initialTypeParam === 'TV' ? initialTypeParam : 'ALL';
  const initialStatusParam = searchParams.get('status');
  const initialFilterStatus =
    initialStatusParam === 'WATCHED' ||
    initialStatusParam === 'WATCHING' ||
    initialStatusParam === 'WANT_TO_WATCH' ||
    initialStatusParam === 'DROPPED'
      ? initialStatusParam
      : 'ALL';
  const initialSearch = searchParams.get('search') ?? '';
  const initialSortParam = searchParams.get('sortBy');
  const initialSortBy: LibrarySortBy =
    initialSortParam === 'rating' ||
    initialSortParam === 'title' ||
    initialSortParam === 'releaseDate' ||
    initialSortParam === 'addedAt'
      ? initialSortParam
      : 'updatedAt';
  const initialYearParam = Number(searchParams.get('year'));
  const initialFilterYear =
    Number.isInteger(initialYearParam) && initialYearParam >= 1800 && initialYearParam <= 2100
      ? initialYearParam
      : null;
  const initialMinPersonalParam = Number(searchParams.get('minPersonalRating'));
  const initialMinPersonalRating =
    Number.isInteger(initialMinPersonalParam) &&
    initialMinPersonalParam >= 1 &&
    initialMinPersonalParam <= 5
      ? initialMinPersonalParam
      : null;
  const initialMinTmdbParam = Number(searchParams.get('minTmdbRating'));
  const initialMinTmdbRating =
    Number.isFinite(initialMinTmdbParam) &&
    searchParams.get('minTmdbRating') !== null &&
    initialMinTmdbParam >= 0 &&
    initialMinTmdbParam <= 10
      ? initialMinTmdbParam
      : null;
  const initialFilterGenre = searchParams
    .getAll('genre')
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v));
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterType, setFilterType] = useState<FilterType>(initialFilterType);
  const [filterStatus, setFilterStatus] = useState<string>(initialFilterStatus);
  const [localSearch, setLocalSearch] = useState(initialSearch);
  const [sortBy, setSortBy] = useState<LibrarySortBy>(initialSortBy);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  // Read-once migration: seed country from localStorage only when the URL
  // carries none; the URL then owns the value, so nothing writes it back.
  const [filterCountry, setFilterCountry] = useState<string[]>(() => {
    const fromUrl = searchParams.getAll('country');
    if (fromUrl.length > 0) return fromUrl;
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem('library-country-filter');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [filterGenre, setFilterGenre] = useState<number[]>(initialFilterGenre);
  const [filterYear, setFilterYear] = useState<number | null>(initialFilterYear);
  const [minPersonalRating, setMinPersonalRating] = useState<number | null>(
    initialMinPersonalRating,
  );
  const [minTmdbRating, setMinTmdbRating] = useState<number | null>(initialMinTmdbRating);
  const [stats, setStats] = useState<LibraryStats | null>(null);
  const [countries, setCountries] = useState<
    Array<{
      iso31661: string;
      name: string;
      movieCount: number;
      tvCount: number;
      totalCount: number;
    }>
  >([]);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(0); // server rows fetched so far
  const [isRefiltering, setIsRefiltering] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [libraryError, setLibraryError] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!session?.user) return;
    fetch('/api/library/countries')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setCountries(data))
      .catch(() => {});
  }, [session]);

  // Stats are non-critical enrichment: any failure just hides the strip.
  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    fetch('/api/library/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setStats(data as LibraryStats);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session]);

  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState<TmdbSearchResponse | null>(null);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const [tmdbSearchError, setTmdbSearchError] = useState(false);
  const [tmdbSaveError, setTmdbSaveError] = useState(false);
  const [savingTmdbId, setSavingTmdbId] = useState<string | null>(null);
  const [editError, setEditError] = useState(false);
  const [pendingEditKeys, setPendingEditKeys] = useState<ReadonlySet<string>>(new Set());
  const tmdbSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tmdbSearchSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (tmdbSearchTimerRef.current) clearTimeout(tmdbSearchTimerRef.current);
    };
  }, []);

  const fetchSeqRef = useRef(0); // stale-response guard
  const hasSettledOnceRef = useRef(false);

  // Debounce the local search input (300 ms), mirroring TMDB search.
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(localSearch), 300);
    return () => clearTimeout(id);
  }, [localSearch]);

  const trimmedSearch = debouncedSearch.trim();
  const genreKey = [...filterGenre].sort((a, b) => a - b).join(',');
  const hasActiveFilters =
    filterType !== 'ALL' ||
    filterStatus !== 'ALL' ||
    trimmedSearch !== '' ||
    filterCountry.length > 0 ||
    filterGenre.length > 0 ||
    filterYear !== null ||
    minPersonalRating !== null ||
    minTmdbRating !== null;
  const activeFilterCount =
    (filterType !== 'ALL' ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0) +
    (trimmedSearch !== '' ? 1 : 0) +
    filterCountry.length +
    filterGenre.length +
    (filterYear !== null ? 1 : 0) +
    (minPersonalRating !== null ? 1 : 0) +
    (minTmdbRating !== null ? 1 : 0);
  const hasMore = nextOffset < total;

  // Persist filter state to the URL (debounced search settles first) so
  // links are shareable. Skip when the serialized form already matches the
  // current URL to avoid replace loops.
  useEffect(() => {
    const params = new URLSearchParams();
    if (filterType !== 'ALL') params.set('entityType', filterType);
    if (filterStatus !== 'ALL') params.set('status', filterStatus);
    if (trimmedSearch) params.set('search', trimmedSearch);
    filterCountry.forEach((c) => params.append('country', c));
    [...filterGenre].sort((a, b) => a - b).forEach((g) => params.append('genre', String(g)));
    if (filterYear !== null) params.set('year', String(filterYear));
    if (minPersonalRating !== null) params.set('minPersonalRating', String(minPersonalRating));
    if (minTmdbRating !== null) params.set('minTmdbRating', String(minTmdbRating));
    params.set('sortBy', sortBy);
    const qs = params.toString();
    if (qs === searchParams.toString()) return;
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [
    filterType,
    filterStatus,
    trimmedSearch,
    filterCountry,
    filterGenre,
    genreKey,
    filterYear,
    minPersonalRating,
    minTmdbRating,
    sortBy,
    pathname,
    router,
    searchParams,
  ]);

  async function fetchPage(offset: number, append: boolean) {
    const seq = ++fetchSeqRef.current;
    if (append) {
      setIsLoadingMore(true);
    } else if (hasSettledOnceRef.current) {
      setIsRefiltering(true);
    }
    try {
      const params = new URLSearchParams();
      if (filterType !== 'ALL') params.set('entityType', filterType);
      if (filterStatus !== 'ALL') params.set('status', filterStatus);
      if (trimmedSearch) params.set('search', trimmedSearch);
      filterCountry.forEach((c) => params.append('country', c));
      [...filterGenre].sort((a, b) => a - b).forEach((g) => params.append('genre', String(g)));
      if (filterYear !== null) params.set('year', String(filterYear));
      if (minPersonalRating !== null) params.set('minPersonalRating', String(minPersonalRating));
      if (minTmdbRating !== null) params.set('minTmdbRating', String(minTmdbRating));
      params.set('sortBy', sortBy);
      params.set('locale', locale);
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(offset));
      const res = await fetch(`/api/library?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch library');
      const data = await res.json(); // {items, total, limit, offset}
      if (seq !== fetchSeqRef.current) return; // stale: ignore entirely
      setTotal(data.total);
      setNextOffset(data.offset + data.items.length);
      if (append) {
        setItems((prev) => {
          const seen = new Set(prev.map((i) => `${i.entityType}:${i.entityId}`));
          return [
            ...prev,
            ...data.items.filter((i: LibraryItem) => !seen.has(`${i.entityType}:${i.entityId}`)),
          ];
        });
        setLoadMoreError(false);
        setLibraryError(false);
      } else {
        setItems(data.items);
        setLibraryError(false);
        setLoadMoreError(false);
      }
    } catch {
      if (seq !== fetchSeqRef.current) return;
      if (append) {
        setLoadMoreError(true); // keep items; inline retry
      } else {
        setLibraryError(true); // never silent, keep items
      }
    } finally {
      if (seq !== fetchSeqRef.current) return;
      setIsLoading(false);
      setIsRefiltering(false);
      setIsLoadingMore(false);
      hasSettledOnceRef.current = true;
    }
  }

  // Fetch the first page whenever the filters change (replaces items).
  useEffect(() => {
    if (!session?.user) return;
    // fetchPage sets pending flags synchronously before its await so the
    // grid can dim immediately; its inputs are the deps listed below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchPage(0, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session,
    filterType,
    filterStatus,
    debouncedSearch,
    filterCountry,
    genreKey,
    filterYear,
    minPersonalRating,
    minTmdbRating,
    sortBy,
    locale,
    reloadNonce,
  ]);

  const handleLoadMore = () => {
    if (isLoadingMore || isRefiltering || libraryError || !hasMore) return;
    void fetchPage(nextOffset, true);
  };

  const handleSearchChange = (value: string) => {
    setLocalSearch(value);
    if (value === '') setDebouncedSearch('');
  };

  const handleClearAllFilters = () => {
    setFilterType('ALL');
    setFilterStatus('ALL');
    setLocalSearch('');
    setDebouncedSearch('');
    setFilterCountry([]);
    setFilterGenre([]);
    setFilterYear(null);
    setMinPersonalRating(null);
    setMinTmdbRating(null);
  };

  const handleRetry = () => setReloadNonce((n) => n + 1);

  const handleTmdbSearch = useCallback((query: string) => {
    setTmdbQuery(query);
    if (query.trim()) setTmdbSaveError(false);
    if (tmdbSearchTimerRef.current) {
      clearTimeout(tmdbSearchTimerRef.current);
    }

    if (!query.trim()) {
      tmdbSearchSeqRef.current++; // invalidate any in-flight search
      setTmdbResults(null);
      setTmdbSearchError(false);
      setTmdbSaveError(false);
      setTmdbSearching(false);
      return;
    }

    const seq = ++tmdbSearchSeqRef.current;
    tmdbSearchTimerRef.current = setTimeout(async () => {
      if (seq !== tmdbSearchSeqRef.current) return;
      setTmdbSearching(true);
      setTmdbSearchError(false);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (seq !== tmdbSearchSeqRef.current) return; // stale: ignore entirely
        if (res.ok) {
          const data = await res.json();
          if (seq !== tmdbSearchSeqRef.current) return;
          setTmdbResults(data);
        } else {
          setTmdbResults(null);
          setTmdbSearchError(true);
        }
      } catch {
        if (seq !== tmdbSearchSeqRef.current) return;
        setTmdbResults(null);
        setTmdbSearchError(true);
      } finally {
        if (seq === tmdbSearchSeqRef.current) setTmdbSearching(false);
      }
    }, 300);
  }, []);

  const saveToLibrary = useCallback(
    async (entityType: 'movie' | 'tv', tmdbId: number) => {
      setSavingTmdbId(`${entityType}:${tmdbId}`);
      setTmdbSaveError(false);
      try {
        const res = await fetch('/api/library/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entityType, tmdbId, watchStatus: 'WANT_TO_WATCH' }),
        });
        if (res.ok) {
          setTmdbQuery('');
          setTmdbResults(null);
          router.push(`/${entityType === 'movie' ? 'movie' : 'tv'}/tmdb/${tmdbId}`);
        } else {
          setTmdbSaveError(true);
        }
      } catch {
        setTmdbSaveError(true);
      } finally {
        setSavingTmdbId(null);
      }
    },
    [router],
  );

  const updateStatus = useCallback(
    async (annotationId: number, newStatus: string) => {
      const item = items.find((i) => i.id === annotationId);
      if (!item) return;
      const pendingKey = `${item.entityType}:${item.entityId}`;
      if (pendingEditKeys.has(pendingKey)) return;
      const snapshot = { ...item };

      const patch: Record<string, unknown> = { watchStatus: newStatus };
      if (newStatus === 'WATCHED' && item.tvSeries?.numberOfEpisodes) {
        patch.currentEpisode = item.tvSeries.numberOfEpisodes;
        patch.totalEpisodes = item.tvSeries.numberOfEpisodes;
      } else if (newStatus === 'WATCHING' || newStatus === 'WANT_TO_WATCH') {
        patch.currentEpisode = 0;
      } else if (newStatus === 'DROPPED') {
        // Keep current episode count when dropping
      }

      setPendingEditKeys((prev) => new Set(prev).add(pendingKey));
      setItems((prev) => prev.map((i) => (i.id === annotationId ? { ...i, ...patch } : i)));
      try {
        const res = await fetch(`/api/annotations/${annotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('Failed to update status');
        if (filterStatus !== 'ALL' && newStatus !== filterStatus) {
          setItems((prev) => prev.filter((i) => i.id !== annotationId));
          setTotal((n) => Math.max(0, n - 1));
          setNextOffset((n) => Math.max(0, n - 1));
        }
        setEditError(false);
      } catch {
        setItems((prev) => prev.map((i) => (i.id === annotationId ? snapshot : i)));
        setEditError(true);
      } finally {
        setPendingEditKeys((prev) => {
          const next = new Set(prev);
          next.delete(pendingKey);
          return next;
        });
      }
    },
    [items, pendingEditKeys, filterStatus],
  );

  const updateEpisode = useCallback(
    async (annotationId: number, currentEpisode: number, totalEpisodes: number | null) => {
      const item = items.find((i) => i.id === annotationId);
      if (!item) return;
      const pendingKey = `${item.entityType}:${item.entityId}`;
      if (pendingEditKeys.has(pendingKey)) return;
      const snapshot = { ...item };

      const patch: Record<string, unknown> = { currentEpisode, totalEpisodes };

      if (totalEpisodes && currentEpisode >= totalEpisodes) {
        patch.watchStatus = 'WATCHED';
        patch.currentEpisode = totalEpisodes;
      } else if (totalEpisodes && currentEpisode > 0 && currentEpisode < totalEpisodes) {
        patch.watchStatus = 'WATCHING';
      } else if (currentEpisode === 0) {
        patch.watchStatus = 'WANT_TO_WATCH';
      }

      setPendingEditKeys((prev) => new Set(prev).add(pendingKey));
      setItems((prev) => prev.map((i) => (i.id === annotationId ? { ...i, ...patch } : i)));
      try {
        const res = await fetch(`/api/annotations/${annotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('Failed to update episode');
        // Episode changes auto-sync watch status; drop the row locally when the
        // resulting status falls outside the active filter (mirrors updateStatus).
        const resultingStatus = (patch.watchStatus as string | undefined) ?? item.watchStatus;
        if (filterStatus !== 'ALL' && resultingStatus && resultingStatus !== filterStatus) {
          setItems((prev) => prev.filter((i) => i.id !== annotationId));
          setTotal((n) => Math.max(0, n - 1));
          setNextOffset((n) => Math.max(0, n - 1));
        }
        setEditError(false);
      } catch {
        setItems((prev) => prev.map((i) => (i.id === annotationId ? snapshot : i)));
        setEditError(true);
      } finally {
        setPendingEditKeys((prev) => {
          const next = new Set(prev);
          next.delete(pendingKey);
          return next;
        });
      }
    },
    [items, pendingEditKeys, filterStatus],
  );

  const updateRating = useCallback(
    async (annotationId: number, rating: number) => {
      const item = items.find((i) => i.id === annotationId);
      if (!item) return;
      const pendingKey = `${item.entityType}:${item.entityId}`;
      if (pendingEditKeys.has(pendingKey)) return;
      const snapshot = { ...item };

      setPendingEditKeys((prev) => new Set(prev).add(pendingKey));
      setItems((prev) =>
        prev.map((i) => (i.id === annotationId ? { ...i, personalRating: rating } : i)),
      );
      try {
        const res = await fetch(`/api/annotations/${annotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ personalRating: rating }),
        });
        if (!res.ok) throw new Error('Failed to update rating');
        if (sortBy === 'rating') {
          setItems((prev) =>
            [...prev].sort((a, b) => {
              const primary = (b.personalRating ?? -Infinity) - (a.personalRating ?? -Infinity);
              if (primary && !Number.isNaN(primary)) return primary;
              return a.entityType === b.entityType
                ? a.entityId - b.entityId
                : a.entityType < b.entityType
                  ? -1
                  : 1;
            }),
          );
        }
        setEditError(false);
      } catch {
        setItems((prev) => prev.map((i) => (i.id === annotationId ? snapshot : i)));
        setEditError(true);
      } finally {
        setPendingEditKeys((prev) => {
          const next = new Set(prev);
          next.delete(pendingKey);
          return next;
        });
      }
    },
    [items, pendingEditKeys, sortBy],
  );

  const removeAnnotation = useCallback(
    async (annotationId: number) => {
      const item = items.find((i) => i.id === annotationId);
      if (!item) return;
      const pendingKey = `${item.entityType}:${item.entityId}`;
      if (pendingEditKeys.has(pendingKey)) return;
      if (!window.confirm(t('removeConfirm'))) return;
      const snapshot = { ...item };
      const snapshotIndex = items.findIndex((i) => i.id === annotationId);

      setPendingEditKeys((prev) => new Set(prev).add(pendingKey));
      setItems((prev) => prev.filter((i) => i.id !== annotationId));
      setTotal((n) => Math.max(0, n - 1));
      setNextOffset((n) => Math.max(0, n - 1));
      try {
        const res = await fetch(`/api/annotations/${annotationId}`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error('Failed to remove annotation');
        setEditError(false);
      } catch {
        setItems((prev) => {
          if (prev.some((i) => i.id === annotationId)) {
            return prev.map((i) => (i.id === annotationId ? snapshot : i));
          }
          const next = [...prev];
          next.splice(Math.min(snapshotIndex, next.length), 0, snapshot);
          return next;
        });
        setTotal((n) => n + 1);
        setNextOffset((n) => n + 1);
        setEditError(true);
      } finally {
        setPendingEditKeys((prev) => {
          const next = new Set(prev);
          next.delete(pendingKey);
          return next;
        });
      }
    },
    [items, pendingEditKeys, t],
  );

  if (!session?.user) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center">
        <p className="text-foreground/50">{t('signInRequired')}</p>
      </div>
    );
  }

  const getTitle = (item: LibraryItem) => {
    if (item.localizedTitle) return item.localizedTitle;
    if (item.entityType === 'MOVIE' && item.movie) return item.movie.title;
    if (item.entityType === 'TV' && item.tvSeries) return item.tvSeries.name;
    return tCommon('unknown');
  };

  const getPoster = (item: LibraryItem, size = 'w300') => {
    const path = item.entityType === 'MOVIE' ? item.movie?.posterPath : item.tvSeries?.posterPath;
    return path ? `${TMDB_IMG}/${size}${path}` : null;
  };

  const getLink = (item: LibraryItem) => {
    if (item.entityType === 'MOVIE') {
      const tmdbId = item.movie?.tmdbId;
      return tmdbId ? `/movie/${tmdbId}` : `/movies/${item.entityId}`;
    }
    const tmdbId = item.tvSeries?.tmdbId;
    return tmdbId ? `/tv/${tmdbId}` : `/tv-series/${item.entityId}`;
  };

  const getYear = (item: LibraryItem) => {
    const date =
      item.entityType === 'MOVIE' ? item.movie?.releaseDate : item.tvSeries?.firstAirDate;
    return date ? new Date(date).getFullYear() : null;
  };

  const hasTmdbResults =
    tmdbResults && (tmdbResults.movies.length > 0 || tmdbResults.tvSeries.length > 0);

  return (
    <div className="min-h-[calc(100vh-4rem)] max-w-7xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">{t('title')}</h1>
        <p className="text-foreground/50">{t('subtitle')}</p>
      </div>

      <LibraryFilterBar
        locale={locale}
        search={localSearch}
        onSearchChange={handleSearchChange}
        filterType={filterType}
        onFilterTypeChange={setFilterType}
        filterStatus={filterStatus}
        onFilterStatusChange={setFilterStatus}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        countries={countries}
        filterCountry={filterCountry}
        onFilterCountryChange={setFilterCountry}
        genres={stats?.genres ?? []}
        filterGenre={filterGenre}
        onFilterGenreChange={setFilterGenre}
        years={stats?.years ?? []}
        filterYear={filterYear}
        onFilterYearChange={setFilterYear}
        minPersonalRating={minPersonalRating}
        onMinPersonalRatingChange={setMinPersonalRating}
        minTmdbRating={minTmdbRating}
        onMinTmdbRatingChange={setMinTmdbRating}
        hasActiveFilters={hasActiveFilters}
        activeFilterCount={activeFilterCount}
        onClearAllFilters={handleClearAllFilters}
        resultTotal={total}
        resultShown={items.length}
        isRefiltering={isRefiltering}
      />

      {stats && (
        <div className="mb-4 space-y-3">
          <div className="grid grid-cols-4 gap-2 md:gap-3">
            {[
              [t('statsTotal'), stats.total],
              [t('watched'), stats.byStatus.WATCHED],
              [
                t('statsMeanRating'),
                `★ ${stats.meanPersonalRating != null ? stats.meanPersonalRating.toFixed(1) : '—'}`,
              ],
              [t('episodeCount'), stats.episodesWatched],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-border bg-surface px-2 py-3 text-center md:px-4"
              >
                <div className="truncate text-base font-bold tabular-nums text-foreground md:text-xl">
                  {value}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-foreground/50 md:text-xs">
                  {label}
                </div>
              </div>
            ))}
          </div>
          {stats.genres.slice(0, 3).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-3">
              <span className="text-sm text-foreground/40">{t('statsTopGenres')}:</span>
              {stats.genres.slice(0, 3).map((genre) => {
                const selected = filterGenre.length === 1 && filterGenre[0] === genre.id;
                return (
                  <button
                    key={genre.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFilterGenre([genre.id])}
                    className={`min-h-11 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                      selected
                        ? 'border-primary/50 bg-primary/20 text-primary'
                        : 'border-border text-foreground/60 hover:border-primary/30 hover:text-primary'
                    }`}
                  >
                    {genre.name} ({genre.count})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[2/3] bg-surface rounded-lg mb-2" />
              <div className="h-4 bg-surface rounded w-3/4 mb-1" />
              <div className="h-3 bg-surface rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : libraryError && items.length === 0 ? (
        <div className="text-center py-20">
          <p role="alert" className="text-xl text-foreground/70 mb-2">
            {t('loadError')}
          </p>
          <p className="text-sm text-foreground/40">{t('loadErrorDescription')}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-4 min-h-11 px-4 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            {t('tryAgain')}
          </button>
        </div>
      ) : items.length === 0 && hasActiveFilters ? (
        <div className="text-center py-20">
          <p className="text-xl text-foreground/70 mb-2">{t('noResults')}</p>
          <p className="text-sm text-foreground/40">{t('noResultsDescription')}</p>
          <button
            type="button"
            onClick={handleClearAllFilters}
            className="mt-4 min-h-11 px-4 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            {t('clearFilters')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-xl text-foreground/70 mb-2">{t('empty')}</p>
          <p className="text-sm text-foreground/40">{t('emptyDescription')}</p>
        </div>
      ) : (
        <>
          {editError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-400/30 bg-red-400/10 p-4 flex items-start justify-between gap-4"
            >
              <p className="text-sm font-medium text-red-400">{t('editFailed')}</p>
              <button
                type="button"
                aria-label={tCommon('close')}
                onClick={() => setEditError(false)}
                className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded text-red-400/70 hover:text-red-400 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          )}
          {libraryError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-400/30 bg-red-400/10 p-4"
            >
              <p className="text-sm font-medium text-red-400">{t('loadError')}</p>
              <p className="text-sm text-foreground/60">{t('loadErrorDescription')}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-3 min-h-11 px-4 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                {t('tryAgain')}
              </button>
            </div>
          )}
          <div
            aria-busy={isRefiltering || undefined}
            className={isRefiltering ? 'opacity-50 transition-opacity' : undefined}
          >
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {items.map((item) => {
                  const poster = getPoster(item);
                  const title = getTitle(item);
                  const link = getLink(item);
                  const year = getYear(item);
                  const totalEps = item.tvSeries?.numberOfEpisodes;
                  const isPendingEdit = pendingEditKeys.has(`${item.entityType}:${item.entityId}`);

                  return (
                    <div key={item.id} className="group flex flex-col [content-visibility:auto]">
                      <Link href={link} className="block relative">
                        <div className="relative aspect-[2/3] rounded-lg overflow-hidden bg-surface mb-2">
                          {poster ? (
                            <TmdbImage
                              src={poster}
                              alt={title}
                              fill
                              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                              className="object-cover group-hover:scale-105 transition-transform duration-200"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-foreground/30 text-sm">
                              {tCommon('noImage')}
                            </div>
                          )}

                          <div
                            className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider text-white ${
                              item.entityType === 'MOVIE' ? 'bg-blue-500/80' : 'bg-purple-500/80'
                            }`}
                          >
                            {item.entityType === 'MOVIE' ? t('movie') : t('tv')}
                          </div>

                          {year && year > 0 && (
                            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-white">
                              {year}
                            </div>
                          )}

                          {item.id > 0 && (
                            <button
                              type="button"
                              disabled={isPendingEdit}
                              onClick={(e) => {
                                e.preventDefault();
                                removeAnnotation(item.id);
                              }}
                              className="absolute top-2 right-2 w-6 h-6 flex items-center justify-center rounded-full bg-black/60 text-white/60 hover:text-red-400 hover:bg-black/80 opacity-0 group-hover:opacity-100 transition-all z-10 disabled:opacity-50"
                              title={t('remove')}
                              aria-label={t('remove')}
                            >
                              <svg
                                className="w-3.5 h-3.5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M6 18L18 6M6 6l12 12"
                                />
                              </svg>
                            </button>
                          )}
                        </div>
                      </Link>

                      <Link href={link}>
                        <h3 className="text-sm font-medium text-white group-hover:text-primary transition-colors line-clamp-1">
                          {title}
                        </h3>
                      </Link>

                      {item.id > 0 && (
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <select
                            aria-label={tAnnotation('watchStatus')}
                            value={item.watchStatus ?? ''}
                            disabled={isPendingEdit}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val) updateStatus(item.id, val);
                            }}
                            style={{ colorScheme: 'dark' }}
                            className={`flex-1 px-2 py-1 rounded border text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer disabled:opacity-50 ${
                              item.watchStatus
                                ? (STATUS_COLORS[item.watchStatus] ??
                                  'border-border bg-surface text-foreground')
                                : 'border-border bg-surface text-foreground'
                            }`}
                          >
                            <option value="WATCHING">{tAnnotation('watching')}</option>
                            <option value="WATCHED">{tAnnotation('watched')}</option>
                            <option value="WANT_TO_WATCH">{tAnnotation('wantToWatch')}</option>
                            <option value="DROPPED">{tAnnotation('dropped')}</option>
                          </select>

                          <div className="flex gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                disabled={isPendingEdit}
                                onClick={() => updateRating(item.id, star)}
                                aria-label={t('rateStars', { title, stars: star })}
                                className="cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <svg
                                  className={`w-3 h-3 ${(item.personalRating ?? 0) >= star ? 'text-yellow-400 fill-yellow-400' : 'text-foreground/20 fill-current'}`}
                                  viewBox="0 0 20 20"
                                >
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.entityType === 'TV' && item.id > 0 && totalEps && totalEps > 0 && (
                        <div className="mt-1.5">
                          <select
                            aria-label={t('episodeCount')}
                            value={item.currentEpisode ?? 0}
                            disabled={isPendingEdit}
                            onChange={(e) => {
                              const ep = Number(e.target.value);
                              updateEpisode(item.id, ep, totalEps);
                            }}
                            style={{ colorScheme: 'dark' }}
                            className="w-full px-2 py-1 rounded border border-border bg-surface text-foreground text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer disabled:opacity-50"
                          >
                            {Array.from({ length: totalEps + 1 }, (_, i) => i).map((ep) => (
                              <option key={ep} value={ep}>
                                {ep === 0 ? t('noEpisodes') : `EP ${ep} / ${totalEps}`}
                              </option>
                            ))}
                          </select>
                          <div className="w-full bg-foreground/10 rounded-full h-1 mt-1">
                            <div
                              className="bg-primary h-1 rounded-full transition-all"
                              style={{
                                width: `${Math.min(100, ((item.currentEpisode ?? 0) / totalEps) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {item.notes && (
                        <p className="text-[10px] text-foreground/40 mt-1 line-clamp-1 italic">
                          &quot;{item.notes}&quot;
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => {
                  const poster = getPoster(item, 'w185');
                  const title = getTitle(item);
                  const link = getLink(item);
                  const year = getYear(item);
                  const totalEps = item.tvSeries?.numberOfEpisodes;
                  const seasons = item.tvSeries?.numberOfSeasons;
                  const overview =
                    item.entityType === 'MOVIE' ? item.movie?.overview : item.tvSeries?.overview;
                  const rating =
                    item.entityType === 'MOVIE'
                      ? item.movie?.voteAverage
                      : item.tvSeries?.voteAverage;
                  const updatedDate = item.updatedAt
                    ? new Date(item.updatedAt).toLocaleDateString(
                        locale === 'th' ? 'th-TH' : 'en-US',
                        { year: 'numeric', month: 'short', day: 'numeric' },
                      )
                    : null;
                  const isPendingEdit = pendingEditKeys.has(`${item.entityType}:${item.entityId}`);

                  return (
                    <div
                      key={item.id}
                      className="group flex gap-4 p-3 rounded-lg bg-surface border border-border hover:border-primary/30 transition-colors [content-visibility:auto]"
                    >
                      <Link href={link} className="flex-shrink-0">
                        <div className="relative w-[80px] aspect-[2/3] rounded-lg overflow-hidden bg-background">
                          {poster ? (
                            <TmdbImage
                              src={poster}
                              alt={title}
                              fill
                              sizes="80px"
                              className="object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-foreground/30 text-xs">
                              {tCommon('noImage')}
                            </div>
                          )}
                          <div
                            className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider text-white ${
                              item.entityType === 'MOVIE' ? 'bg-blue-500/80' : 'bg-purple-500/80'
                            }`}
                          >
                            {item.entityType === 'MOVIE' ? t('movie') : t('tv')}
                          </div>
                        </div>
                      </Link>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link href={link}>
                              <h3 className="text-sm font-medium text-white group-hover:text-primary transition-colors line-clamp-1">
                                {title}
                              </h3>
                            </Link>
                            <p className="text-xs text-foreground/40 mt-0.5">
                              {year && <span>{year}</span>}
                              {(() => {
                                const codes =
                                  item.entityType === 'MOVIE'
                                    ? item.movie?.productionCountries
                                    : item.tvSeries?.productionCountries;
                                const primaryCountry = codes?.[0]?.iso31661;
                                return primaryCountry ? (
                                  <span>
                                    {' '}
                                    · {getDisplayName(primaryCountry, primaryCountry, locale)}
                                  </span>
                                ) : null;
                              })()}
                              {item.entityType === 'TV' && seasons && seasons > 0 && (
                                <span> · {t('seasons', { count: seasons })}</span>
                              )}
                              {item.entityType === 'TV' && totalEps && totalEps > 0 && (
                                <span> · {t('episodes', { count: totalEps })}</span>
                              )}
                              {rating != null && rating > 0 && (
                                <span> · ★ {rating.toFixed(1)}</span>
                              )}
                            </p>
                          </div>
                          {item.id > 0 && (
                            <button
                              type="button"
                              disabled={isPendingEdit}
                              onClick={() => removeAnnotation(item.id)}
                              className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded text-foreground/30 hover:text-red-400 transition-colors disabled:opacity-50"
                              title={t('remove')}
                              aria-label={t('remove')}
                            >
                              <svg
                                className="w-4 h-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M6 18L18 6M6 6l12 12"
                                />
                              </svg>
                            </button>
                          )}
                        </div>

                        {item.notes && (
                          <p className="text-[11px] text-foreground/40 mt-1 line-clamp-1 italic">
                            &quot;{item.notes}&quot;
                          </p>
                        )}

                        {overview && (
                          <p className="text-[11px] text-foreground/30 mt-1 line-clamp-2">
                            {overview}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {item.id > 0 && (
                            <select
                              aria-label={tAnnotation('watchStatus')}
                              value={item.watchStatus ?? ''}
                              disabled={isPendingEdit}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val) updateStatus(item.id, val);
                              }}
                              style={{ colorScheme: 'dark' }}
                              className={`px-2 py-1 rounded border text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer disabled:opacity-50 ${
                                item.watchStatus
                                  ? (STATUS_COLORS[item.watchStatus] ??
                                    'border-border bg-background text-foreground')
                                  : 'border-border bg-background text-foreground'
                              }`}
                            >
                              <option value="WATCHING">{tAnnotation('watching')}</option>
                              <option value="WATCHED">{tAnnotation('watched')}</option>
                              <option value="WANT_TO_WATCH">{tAnnotation('wantToWatch')}</option>
                              <option value="DROPPED">{tAnnotation('dropped')}</option>
                            </select>
                          )}

                          {item.entityType === 'TV' && totalEps && totalEps > 0 && item.id > 0 && (
                            <select
                              aria-label={t('episodeCount')}
                              value={item.currentEpisode ?? 0}
                              disabled={isPendingEdit}
                              onChange={(e) => {
                                const ep = Number(e.target.value);
                                updateEpisode(item.id, ep, totalEps);
                              }}
                              style={{ colorScheme: 'dark' }}
                              className="px-2 py-1 rounded border border-border bg-background text-foreground text-[11px] focus:outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer disabled:opacity-50"
                            >
                              {Array.from({ length: totalEps + 1 }, (_, i) => i).map((ep) => (
                                <option key={ep} value={ep}>
                                  {ep === 0 ? t('noEpisodes') : `EP ${ep} / ${totalEps}`}
                                </option>
                              ))}
                            </select>
                          )}

                          {item.id > 0 && (
                            <div className="flex gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  disabled={isPendingEdit}
                                  onClick={() => updateRating(item.id, star)}
                                  aria-label={t('rateStars', { title, stars: star })}
                                  className="cursor-pointer transition-colors disabled:opacity-50"
                                >
                                  <svg
                                    className={`w-3.5 h-3.5 ${(item.personalRating ?? 0) >= star ? 'text-yellow-400 fill-yellow-400' : 'text-foreground/20 fill-current'}`}
                                    viewBox="0 0 20 20"
                                  >
                                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                  </svg>
                                </button>
                              ))}
                            </div>
                          )}

                          {updatedDate && (
                            <span className="text-[10px] text-foreground/30 ml-auto">
                              {t('lastUpdated', { date: updatedDate })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {!isLoading && items.length > 0 && hasMore && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMore || isRefiltering || libraryError}
            className="min-h-11 px-6 rounded-lg border border-border bg-surface text-foreground text-sm font-medium hover:bg-surface-hover transition-colors disabled:opacity-50"
          >
            {t('loadMore')}
          </button>
        </div>
      )}
      {loadMoreError && items.length > 0 && (
        <div className="mt-4 text-center">
          <p role="alert" className="text-sm text-red-400">
            {t('loadMoreError')}
          </p>
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMore || isRefiltering || libraryError}
            className="mt-3 min-h-11 px-4 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {t('tryAgain')}
          </button>
        </div>
      )}

      <div className="mt-12">
        <h2 className="text-xl font-bold text-white mb-4">{t('addToLibrary')}</h2>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <svg
              className="w-5 h-5 text-foreground/40"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
          <input
            type="text"
            aria-label={t('searchTmdbPlaceholder')}
            value={tmdbQuery}
            onChange={(e) => handleTmdbSearch(e.target.value)}
            placeholder={t('searchTmdbPlaceholder')}
            className="w-full pl-12 pr-12 py-3 bg-surface border border-border rounded-xl text-foreground text-base placeholder:text-foreground/40 focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all"
          />
          {tmdbQuery && (
            <button
              type="button"
              aria-label={tCommon('clearSearch')}
              onClick={() => handleTmdbSearch('')}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-foreground/40 hover:text-foreground"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>

        {tmdbQuery && (
          <div className="mt-4">
            {tmdbSaveError && (
              <p role="alert" className="mb-3 text-sm text-red-400">
                {t('tmdbSaveError')}
              </p>
            )}
            {tmdbSearching ? (
              <div className="flex items-center justify-center py-8">
                <svg className="w-6 h-6 text-primary animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
              </div>
            ) : tmdbSearchError ? (
              <div className="bg-surface border border-border rounded-xl p-6 text-center">
                <p role="alert" className="text-red-400 text-sm">
                  {t('tmdbSearchError')}
                </p>
              </div>
            ) : hasTmdbResults ? (
              <div className="bg-surface border border-border rounded-xl p-4">
                <p className="text-xs text-foreground/50 mb-3">{t('tmdbSearchResultsHint')}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {tmdbResults!.movies.map((movie) => (
                    <button
                      key={`movie-${movie.tmdbId}`}
                      type="button"
                      onClick={() => saveToLibrary('movie', movie.tmdbId)}
                      disabled={savingTmdbId === `movie:${movie.tmdbId}`}
                      className="group relative flex flex-col rounded-lg overflow-hidden bg-background border border-border hover:border-blue-500/50 transition-all text-left disabled:opacity-50"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden">
                        {movie.posterPath ? (
                          <TmdbImage
                            src={`${TMDB_IMG}/w300${movie.posterPath}`}
                            alt={movie.title}
                            fill
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-200"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full bg-muted flex items-center justify-center text-sm text-foreground/40">
                            {tCommon('noImage')}
                          </div>
                        )}
                        <div className="absolute top-2 left-2 bg-blue-500/80 text-[10px] font-bold uppercase tracking-wider text-white px-2 py-0.5 rounded">
                          {t('movie')}
                        </div>
                        {savingTmdbId === `movie:${movie.tmdbId}` && (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <svg
                              className="w-8 h-8 text-white animate-spin"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              />
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                              />
                            </svg>
                          </div>
                        )}
                        {movie.voteAverage != null && movie.voteAverage > 0 && (
                          <div className="absolute top-2 right-2 flex items-center gap-0.5 bg-black/70 text-[10px] font-semibold text-yellow-400 px-1.5 py-0.5 rounded">
                            ★ {movie.voteAverage.toFixed(1)}
                          </div>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-blue-400 transition-colors">
                          {movie.title}
                        </p>
                        {movie.releaseDate && (
                          <p className="text-[10px] text-foreground/40 mt-0.5">
                            {new Date(movie.releaseDate).getFullYear()}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                  {tmdbResults!.tvSeries.map((series) => (
                    <button
                      key={`tv-${series.tmdbId}`}
                      type="button"
                      onClick={() => saveToLibrary('tv', series.tmdbId)}
                      disabled={savingTmdbId === `tv:${series.tmdbId}`}
                      className="group relative flex flex-col rounded-lg overflow-hidden bg-background border border-border hover:border-purple-500/50 transition-all text-left disabled:opacity-50"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden">
                        {series.posterPath ? (
                          <TmdbImage
                            src={`${TMDB_IMG}/w300${series.posterPath}`}
                            alt={series.name}
                            fill
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-200"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full bg-muted flex items-center justify-center text-sm text-foreground/40">
                            {tCommon('noImage')}
                          </div>
                        )}
                        <div className="absolute top-2 left-2 bg-purple-500/80 text-[10px] font-bold uppercase tracking-wider text-white px-2 py-0.5 rounded">
                          {t('tv')}
                        </div>
                        {savingTmdbId === `tv:${series.tmdbId}` && (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <svg
                              className="w-8 h-8 text-white animate-spin"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              />
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                              />
                            </svg>
                          </div>
                        )}
                        {series.voteAverage != null && series.voteAverage > 0 && (
                          <div className="absolute top-2 right-2 flex items-center gap-0.5 bg-black/70 text-[10px] font-semibold text-yellow-400 px-1.5 py-0.5 rounded">
                            ★ {series.voteAverage.toFixed(1)}
                          </div>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-purple-400 transition-colors">
                          {series.name}
                        </p>
                        {series.firstAirDate && (
                          <p className="text-[10px] text-foreground/40 mt-0.5">
                            {new Date(series.firstAirDate).getFullYear()}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-6 text-center">
                <p className="text-foreground/50 text-sm">{t('noResults')}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
