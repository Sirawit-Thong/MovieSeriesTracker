'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import SearchBar from '@/components/search/SearchBar';
import SearchResults, {
  type SearchResultsData,
  type SearchTypeFilter,
} from '@/components/search/SearchResults';

const RECENT_SEARCHES_KEY = 'mst-recent-searches';
const EMPTY_RECENTS: string[] = [];
let cachedRecentsRaw: string | null = null;
let cachedRecents: string[] = EMPTY_RECENTS;

function subscribeRecents() {
  return () => {};
}

function getRecentSnapshot(): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(RECENT_SEARCHES_KEY);
  } catch {}
  if (raw !== cachedRecentsRaw) {
    cachedRecentsRaw = raw;
    try {
      cachedRecents = raw ? (JSON.parse(raw) as string[]) : EMPTY_RECENTS;
    } catch {
      cachedRecents = EMPTY_RECENTS;
    }
  }
  return cachedRecents;
}

function getServerRecentSnapshot(): string[] {
  return EMPTY_RECENTS;
}

function saveRecentSearch(q: string): void {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const prev: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    const next = [q, ...prev.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, 6);
    if (next.join('\0') !== prev.join('\0')) {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    }
  } catch {}
}

/**
 * Client-side search content with debounced input, URL sync,
 * and results fetched from the /api/search endpoint.
 *
 * Debouncing is handled by SearchBar (300ms). This component receives
 * the already-debounced value via onSearch and drives URL + API from there.
 */
export default function SearchContent() {
  const t = useTranslations('Search');
  const tCommon = useTranslations('Common');
  const searchParams = useSearchParams();

  const initialQuery = searchParams.get('q') ?? '';
  const initialTypeParam = searchParams.get('type');
  const initialType: SearchTypeFilter =
    initialTypeParam === 'movie' || initialTypeParam === 'tv' || initialTypeParam === 'person'
      ? initialTypeParam
      : 'all';
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResultsData | null>(null);
  const [typeFilter, setTypeFilter] = useState<SearchTypeFilter>(initialType);
  const [loadError, setLoadError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [resultsPage, setResultsPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const loadMoreSeqRef = useRef(0);
  const [, setRecentsVersion] = useState(0);
  const recentSearches = useSyncExternalStore(
    subscribeRecents,
    getRecentSnapshot,
    getServerRecentSnapshot,
  );
  // Start loading when arriving with a query in the URL (initial fetch in flight)
  const [isLoading, setIsLoading] = useState(initialQuery !== '');
  const [prevQuery, setPrevQuery] = useState(initialQuery);

  // Render-time adjustments (React-sanctioned — no setState in effects):
  // - when the query changes, reflect the new loading state immediately
  // - when the query is cleared, drop stale results
  if (prevQuery !== query) {
    setPrevQuery(query);
    setIsLoading(query !== '');
    // A new query supersedes any in-flight load-more: its seq-guarded
    // finally would skip the reset and leave the button stuck disabled.
    if (isLoadingMore) setIsLoadingMore(false);
  }
  if (!query && (results !== null || loadError || hasMore || isLoadingMore)) {
    setResults(null);
    setLoadError(false);
    setHasMore(false);
    setIsLoadingMore(false);
  }

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) {
      params.set('q', query);
    }
    if (typeFilter !== 'all') {
      params.set('type', typeFilter);
    }
    const newUrl = query
      ? `${window.location.pathname}?${params.toString()}`
      : window.location.pathname;
    window.history.replaceState(null, '', newUrl);
  }, [query, typeFilter]);

  // Pure fetch — no setState, no hooks; returns data or null on failure
  const fetchResults = useCallback(
    async (q: string, page: number): Promise<SearchResultsData | null> => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&page=${page}`);
        if (!res.ok) return null;
        return (await res.json()) as SearchResultsData;
      } catch {
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!query) return;

    let cancelled = false;
    loadMoreSeqRef.current++; // invalidate any in-flight load-more

    fetchResults(query, 1)
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setResults(data);
          setResultsPage(data.page ?? 1);
          setHasMore(!!data.hasMore);
          setLoadMoreError(false);
          setLoadError(false);
        } else {
          setResults(null);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [query, fetchResults, reloadNonce]);

  // SearchBar already debounces (300ms) before calling onSearch
  const handleSearch = useCallback((value: string) => {
    setQuery(value);
    const q = value.trim();
    if (q) {
      saveRecentSearch(q);
      setRecentsVersion((v) => v + 1);
    }
  }, []);

  const handleRetry = useCallback(() => {
    setLoadError(false);
    setIsLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  async function handleLoadMore() {
    if (isLoadingMore || !hasMore || !query) return;
    const seq = ++loadMoreSeqRef.current;
    const nextPage = resultsPage + 1;
    setIsLoadingMore(true);
    try {
      const data = await fetchResults(query, nextPage);
      if (seq !== loadMoreSeqRef.current) return; // stale: a new search superseded this
      if (!data) {
        setLoadMoreError(true); // keep loaded items; inline retry re-requests this page
        return;
      }
      setResults((prev) => {
        if (!prev) return data;
        const appendDeduped = <T extends { tmdbId: number }>(existing: T[], incoming: T[]) => {
          const seen = new Set(existing.map((i) => i.tmdbId));
          return [...existing, ...incoming.filter((i) => !seen.has(i.tmdbId))];
        };
        return {
          movies: appendDeduped(prev.movies, data.movies),
          tvSeries: appendDeduped(prev.tvSeries, data.tvSeries),
          persons: appendDeduped(prev.persons, data.persons),
          page: data.page ?? nextPage,
          hasMore: !!data.hasMore,
        };
      });
      setResultsPage(data.page ?? nextPage);
      setHasMore(!!data.hasMore);
      setLoadMoreError(false);
    } finally {
      if (seq === loadMoreSeqRef.current) {
        setIsLoadingMore(false);
      }
    }
  }

  const typeTabs: Array<{ value: SearchTypeFilter; label: string; count: number }> = results
    ? [
        {
          value: 'all',
          label: t('all'),
          count: results.movies.length + results.tvSeries.length + results.persons.length,
        },
        { value: 'movie', label: t('movies'), count: results.movies.length },
        { value: 'tv', label: t('tvSeries'), count: results.tvSeries.length },
        { value: 'person', label: t('people'), count: results.persons.length },
      ]
    : [];

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="max-w-5xl mx-auto px-4 py-6 md:px-6 md:py-8 lg:px-8">
        <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-6">{t('title')}</h1>

        <div className="sticky top-14 z-30 -mx-4 bg-background/95 px-4 py-3 backdrop-blur-sm md:top-16 md:mx-0 md:px-0">
          <SearchBar value={query} onSearch={handleSearch} isLoading={isLoading} />
        </div>

        {loadError && query && !isLoading ? (
          <div className="mt-8 text-center py-20">
            <p role="alert" className="text-foreground/70 text-lg mb-4">
              {t('loadFailed')}
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="min-h-11 px-4 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              {tCommon('tryAgain')}
            </button>
          </div>
        ) : (
          <>
            {results && query && !isLoading && (
              <div
                className="mt-8 flex gap-1 overflow-x-auto scrollbar-hide bg-surface border border-border rounded-lg p-1 max-w-full"
                role="group"
                aria-label={t('title')}
              >
                {typeTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    aria-pressed={typeFilter === tab.value}
                    onClick={() => setTypeFilter(tab.value)}
                    className={`min-h-11 shrink-0 whitespace-nowrap px-3 rounded-md text-xs font-medium transition-colors ${
                      typeFilter === tab.value
                        ? 'bg-primary text-white'
                        : 'text-foreground/60 hover:text-white'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
            )}

            <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
              <div>
                <SearchResults
                  results={results}
                  isLoading={isLoading}
                  query={query}
                  activeType={typeFilter}
                />

                {results && query && !isLoading && (
                  <div className="mt-8 text-center">
                    {loadMoreError ? (
                      <>
                        <p role="alert" className="text-sm text-red-400 mb-3">
                          {t('loadFailed')}
                        </p>
                        <button
                          type="button"
                          onClick={handleLoadMore}
                          disabled={isLoadingMore}
                          className="min-h-11 px-6 rounded-lg border border-border bg-surface text-foreground text-sm font-medium hover:bg-surface-hover transition-colors disabled:opacity-50"
                        >
                          {tCommon('tryAgain')}
                        </button>
                      </>
                    ) : hasMore ? (
                      <button
                        type="button"
                        onClick={handleLoadMore}
                        disabled={isLoadingMore}
                        className="min-h-11 px-6 rounded-lg border border-border bg-surface text-foreground text-sm font-medium hover:bg-surface-hover transition-colors disabled:opacity-50"
                      >
                        {isLoadingMore ? t('searching') : t('loadMore')}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
              <aside className="mt-8 space-y-4 lg:mt-0">
                <div className="rounded-xl border border-border bg-surface p-5">
                  <h2 className="mb-2 text-sm font-semibold text-foreground">{t('scopeTitle')}</h2>
                  <p className="text-sm leading-relaxed text-foreground/60">{t('scopeDesc')}</p>
                </div>
                {recentSearches.length > 0 && (
                  <div className="rounded-xl border border-border bg-surface p-5">
                    <h2 className="mb-3 text-sm font-semibold text-foreground">
                      {t('recentSearches')}
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setQuery(r)}
                          className="min-h-11 rounded-full border border-border bg-background px-3 text-sm text-foreground/70 transition-colors hover:border-primary/40 hover:text-primary"
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
