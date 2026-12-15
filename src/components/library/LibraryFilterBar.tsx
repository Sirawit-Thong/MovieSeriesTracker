'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import CountryFilter from '@/components/media/CountryFilter';
import GenreFilter, { type LibraryGenre } from '@/components/library/GenreFilter';
import { getDisplayName } from '@/lib/i18n/country-names';

export type FilterType = 'ALL' | 'MOVIE' | 'TV';
export type LibrarySortBy = 'updatedAt' | 'rating' | 'title' | 'releaseDate' | 'addedAt';
export type ViewMode = 'grid' | 'list';

type Country = {
  iso31661: string;
  name: string;
  movieCount: number;
  tvCount: number;
  totalCount: number;
};

type LibraryFilterBarProps = {
  locale: string;
  search: string;
  onSearchChange: (v: string) => void;
  filterType: FilterType;
  onFilterTypeChange: (v: FilterType) => void;
  filterStatus: string;
  onFilterStatusChange: (v: string) => void;
  sortBy: LibrarySortBy;
  onSortByChange: (v: LibrarySortBy) => void;
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
  countries: Country[];
  filterCountry: string[];
  onFilterCountryChange: (codes: string[]) => void;
  genres: LibraryGenre[];
  filterGenre: number[];
  onFilterGenreChange: (ids: number[]) => void;
  years: number[];
  filterYear: number | null;
  onFilterYearChange: (year: number | null) => void;
  minPersonalRating: number | null;
  onMinPersonalRatingChange: (value: number | null) => void;
  minTmdbRating: number | null;
  onMinTmdbRatingChange: (value: number | null) => void;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  onClearAllFilters: () => void;
  resultTotal: number;
  resultShown: number;
  isRefiltering: boolean;
};

const SHEET_ID = 'library-filters-sheet';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function LibraryFilterBar({
  locale,
  search,
  onSearchChange,
  filterType,
  onFilterTypeChange,
  filterStatus,
  onFilterStatusChange,
  sortBy,
  onSortByChange,
  viewMode,
  onViewModeChange,
  countries,
  filterCountry,
  onFilterCountryChange,
  genres,
  filterGenre,
  onFilterGenreChange,
  years,
  filterYear,
  onFilterYearChange,
  minPersonalRating,
  onMinPersonalRatingChange,
  minTmdbRating,
  onMinTmdbRatingChange,
  hasActiveFilters,
  activeFilterCount,
  onClearAllFilters,
  resultTotal,
  resultShown,
  isRefiltering,
}: LibraryFilterBarProps) {
  const t = useTranslations('Library');
  const [sheetOpen, setSheetOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  // Move focus into the sheet on open; lock body scroll while it is open.
  useEffect(() => {
    if (!sheetOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const firstFocusable =
      panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    if (firstFocusable) {
      firstFocusable.focus();
    } else {
      sheetRef.current?.focus();
    }
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [sheetOpen]);

  // Return focus to the Filters trigger when the sheet closes.
  useEffect(() => {
    if (sheetOpen) {
      wasOpenRef.current = true;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [sheetOpen]);

  const closeSheet = () => setSheetOpen(false);

  // Auto-close the mobile sheet when the viewport crosses to >= md, where
  // the sheet is not rendered (md:hidden) and the desktop toolbar takes over.
  // Closing via setSheetOpen runs the existing scroll-lock/focus-return cleanup.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    function handleChange(e: MediaQueryListEvent) {
      if (e.matches) {
        setSheetOpen(false);
      }
    }
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Sheet keyboard handling lives on document while open, so Esc/Tab still
  // work when focus has fallen back to <body> (e.g. the focused element
  // unmounted) instead of staying inside the sheet subtree.
  useEffect(() => {
    if (!sheetOpen) return;
    function handleDocumentKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSheetOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) {
        e.preventDefault();
        return;
      }
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const insidePanel = active instanceof Node && panel.contains(active);
      if (e.shiftKey) {
        if (!insidePanel || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!insidePanel || active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', handleDocumentKeyDown);
    return () => document.removeEventListener('keydown', handleDocumentKeyDown);
  }, [sheetOpen]);

  const statusOptions = [
    { value: 'ALL', label: t('statusAll') },
    { value: 'WATCHED', label: t('watched') },
    { value: 'WATCHING', label: t('watching') },
    { value: 'WANT_TO_WATCH', label: t('wantToWatch') },
    { value: 'DROPPED', label: t('dropped') },
  ];

  const sortOptions = [
    { value: 'updatedAt' as LibrarySortBy, label: t('sortUpdated') },
    { value: 'rating' as LibrarySortBy, label: t('sortRating') },
    { value: 'title' as LibrarySortBy, label: t('sortTitle') },
    { value: 'releaseDate' as LibrarySortBy, label: t('sortReleaseDate') },
    { value: 'addedAt' as LibrarySortBy, label: t('sortAdded') },
  ];

  const genreName = (id: number) => genres.find((g) => g.id === id)?.name ?? String(id);

  const selectClassName =
    'min-h-11 px-3 rounded-lg border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50';

  const statusLabel = (value: string) =>
    statusOptions.find((option) => option.value === value)?.label ?? value;

  const renderSearchInput = () => (
    <input
      type="text"
      aria-label={t('search')}
      placeholder={t('searchPlaceholder')}
      value={search}
      onChange={(e) => onSearchChange(e.target.value)}
      className="w-full min-h-11 flex-1 px-4 rounded-lg border border-border bg-surface text-foreground text-sm placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50"
    />
  );

  const renderTypeSegmented = (fullWidth = false, labelledBy?: string) => (
    <div
      role="group"
      aria-label={labelledBy ? undefined : t('type')}
      aria-labelledby={labelledBy}
      className={`flex gap-1 bg-surface border border-border rounded-lg p-1 ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      {(['ALL', 'MOVIE', 'TV'] as const).map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={filterType === type}
          onClick={() => onFilterTypeChange(type)}
          className={`min-h-11 px-3 rounded-md text-xs font-medium transition-colors ${
            fullWidth ? 'flex-1' : ''
          } ${
            filterType === type ? 'bg-primary text-white' : 'text-foreground/60 hover:text-white'
          }`}
        >
          {type === 'ALL' ? t('all') : type === 'MOVIE' ? t('movies') : t('tvSeries')}
        </button>
      ))}
    </div>
  );

  const renderViewSegmented = () => (
    <div
      role="group"
      aria-label={t('view')}
      className="flex gap-1 bg-surface border border-border rounded-lg p-1"
    >
      <button
        type="button"
        aria-pressed={viewMode === 'grid'}
        onClick={() => onViewModeChange('grid')}
        className={`min-h-11 px-3 rounded-md text-xs font-medium transition-colors ${
          viewMode === 'grid' ? 'bg-primary text-white' : 'text-foreground/60 hover:text-white'
        }`}
      >
        {t('gridView')}
      </button>
      <button
        type="button"
        aria-pressed={viewMode === 'list'}
        onClick={() => onViewModeChange('list')}
        className={`min-h-11 px-3 rounded-md text-xs font-medium transition-colors ${
          viewMode === 'list' ? 'bg-primary text-white' : 'text-foreground/60 hover:text-white'
        }`}
      >
        {t('listView')}
      </button>
    </div>
  );

  const renderPill = (label: string, onRemove: () => void, key: string) => (
    <button
      key={key}
      type="button"
      onClick={onRemove}
      aria-label={t('removeFilter', { filter: label })}
      className="flex min-h-11 min-w-0 items-center gap-1 px-3 text-xs rounded-full bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 transition-colors"
    >
      <span className="truncate">{label}</span>
      <svg
        aria-hidden="true"
        className="w-3 h-3 flex-shrink-0"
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
  );

  const trimmedSearch = search.trim();

  return (
    <>
      <div className="sticky top-14 md:top-16 z-40 bg-background/95 backdrop-blur-sm">
        <div className="flex items-center gap-2 py-2 md:hidden">
          {renderSearchInput()}
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            aria-controls={SHEET_ID}
            aria-label={
              activeFilterCount > 0
                ? t('filtersActive', { count: activeFilterCount })
                : t('filters')
            }
            className="flex min-h-11 items-center gap-2 px-3 rounded-lg border border-border bg-surface text-sm text-foreground/70 hover:text-white transition-colors"
          >
            {t('filters')}
            {activeFilterCount > 0 && (
              <span className="bg-primary text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                {activeFilterCount}
              </span>
            )}
          </button>
          {renderViewSegmented()}
        </div>

        <div className="hidden md:flex items-center gap-3 py-2">
          {renderSearchInput()}
          {renderTypeSegmented()}
          {renderViewSegmented()}
        </div>

        <div className="hidden md:flex flex-wrap items-center gap-3 pb-2">
          <div className="flex items-center gap-2">
            <label htmlFor="library-status-filter" className="text-sm text-foreground/70">
              {t('status')}
            </label>
            <select
              id="library-status-filter"
              value={filterStatus}
              onChange={(e) => onFilterStatusChange(e.target.value)}
              style={{ colorScheme: 'dark' }}
              className="min-h-11 px-3 rounded-lg border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="library-sort-filter" className="text-sm text-foreground/70">
              {t('sortBy')}
            </label>
            <select
              id="library-sort-filter"
              value={sortBy}
              onChange={(e) => onSortByChange(e.target.value as LibrarySortBy)}
              style={{ colorScheme: 'dark' }}
              className="min-h-11 px-3 rounded-lg border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <CountryFilter
            countries={countries}
            value={filterCountry}
            onChange={onFilterCountryChange}
            label={t('country')}
            showCounts={false}
          />

          <GenreFilter
            genres={genres}
            value={filterGenre}
            onChange={onFilterGenreChange}
            label={t('genre')}
          />

          <div className="flex items-center gap-2">
            <label htmlFor="library-year-filter" className="text-sm text-foreground/70">
              {t('year')}
            </label>
            <select
              id="library-year-filter"
              value={filterYear ?? ''}
              onChange={(e) => onFilterYearChange(e.target.value === '' ? null : Number(e.target.value))}
              style={{ colorScheme: 'dark' }}
              className={selectClassName}
            >
              <option value="">{t('allYears')}</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="library-min-personal-filter" className="text-sm text-foreground/70">
              {t('yourRating')}
            </label>
            <select
              id="library-min-personal-filter"
              value={minPersonalRating ?? ''}
              onChange={(e) => onMinPersonalRatingChange(e.target.value === '' ? null : Number(e.target.value))}
              style={{ colorScheme: 'dark' }}
              className={selectClassName}
            >
              <option value="">{t('allRatings')}</option>
              {[3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}+
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="library-min-tmdb-filter" className="text-sm text-foreground/70">
              {t('minTmdbRating')}
            </label>
            <select
              id="library-min-tmdb-filter"
              value={minTmdbRating ?? ''}
              onChange={(e) => onMinTmdbRatingChange(e.target.value === '' ? null : Number(e.target.value))}
              style={{ colorScheme: 'dark' }}
              className={selectClassName}
            >
              <option value="">{t('allRatings')}</option>
              {[6, 7, 8].map((value) => (
                <option key={value} value={value}>
                  {value}+
                </option>
              ))}
            </select>
          </div>

          {resultTotal > 0 && (
            <p className="ml-auto text-sm text-foreground/50">
              {t('showingResults', { shown: resultShown, total: resultTotal })}
            </p>
          )}
        </div>
      </div>

      {resultTotal > 0 && (
        <p className="mt-3 text-sm text-foreground/50 md:hidden">
          {t('showingResults', { shown: resultShown, total: resultTotal })}
        </p>
      )}

      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 mt-3 mb-4">
          {trimmedSearch !== '' &&
            renderPill(
              `${t('search')}: \u201C${trimmedSearch}\u201D`,
              () => onSearchChange(''),
              'search',
            )}
          {filterType !== 'ALL' &&
            renderPill(
              `${t('type')}: ${filterType === 'MOVIE' ? t('movies') : t('tvSeries')}`,
              () => onFilterTypeChange('ALL'),
              'type',
            )}
          {filterStatus !== 'ALL' &&
            renderPill(
              `${t('status')}: ${statusLabel(filterStatus)}`,
              () => onFilterStatusChange('ALL'),
              'status',
            )}
          {filterCountry.map((code) => {
            const englishName = countries.find((c) => c.iso31661 === code)?.name ?? code;
            const label = getDisplayName(code, englishName, locale);
            return renderPill(
              label,
              () => onFilterCountryChange(filterCountry.filter((c) => c !== code)),
              `country-${code}`,
            );
          })}
          {filterGenre.map((id) =>
            renderPill(
              genreName(id),
              () => onFilterGenreChange(filterGenre.filter((g) => g !== id)),
              `genre-${id}`,
            ),
          )}
          {filterYear !== null &&
            renderPill(
              `${t('year')}: ${filterYear}`,
              () => onFilterYearChange(null),
              'year',
            )}
          {minPersonalRating !== null &&
            renderPill(
              `${t('yourRating')}: ${minPersonalRating}+`,
              () => onMinPersonalRatingChange(null),
              'minPersonalRating',
            )}
          {minTmdbRating !== null &&
            renderPill(
              `${t('minTmdbRating')}: ${minTmdbRating}+`,
              () => onMinTmdbRatingChange(null),
              'minTmdbRating',
            )}
          <button
            type="button"
            onClick={onClearAllFilters}
            className="min-h-11 px-3 text-sm text-foreground/40 hover:text-red-400 transition-colors"
          >
            {t('clearFilters')}
          </button>
        </div>
      )}

      {/* Mobile filter sheet (live-apply: same setters as the desktop toolbar) */}
      {sheetOpen && (
        <div
          id={SHEET_ID}
          ref={sheetRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={t('filters')}
          className="fixed inset-0 z-[60] outline-none md:hidden"
        >
          <div className="absolute inset-0 bg-black/60" onClick={closeSheet} aria-hidden="true" />
          <div
            ref={panelRef}
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-background border-t border-border"
          >
            <div className="flex items-center justify-between px-4 pt-4">
              <h2 className="text-lg font-semibold text-white">{t('filters')}</h2>
              <button
                type="button"
                onClick={closeSheet}
                aria-label={t('done')}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-foreground/60 hover:text-white transition-colors"
              >
                <svg
                  aria-hidden="true"
                  className="w-5 h-5"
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
            </div>

            <div className="space-y-5 px-4 pb-4">
              <div>
                <h3 id="library-sheet-type-heading" className="text-sm font-medium text-white mb-2">
                  {t('type')}
                </h3>
                {renderTypeSegmented(true, 'library-sheet-type-heading')}
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-white mb-1">{t('status')}</legend>
                {statusOptions.map((option) => (
                  <label
                    key={option.value}
                    className="flex min-h-11 cursor-pointer items-center gap-3 px-2 text-sm text-foreground/80"
                  >
                    <input
                      type="radio"
                      name="library-sheet-status"
                      checked={filterStatus === option.value}
                      onChange={() => onFilterStatusChange(option.value)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </fieldset>

              <div>
                <h3 className="text-sm font-medium text-white mb-2">{t('country')}</h3>
                <CountryFilter
                  variant="inline"
                  showCounts={false}
                  countries={countries}
                  value={filterCountry}
                  onChange={onFilterCountryChange}
                />
              </div>

              <div>
                <h3 className="text-sm font-medium text-white mb-2">{t('genre')}</h3>
                <GenreFilter
                  variant="inline"
                  genres={genres}
                  value={filterGenre}
                  onChange={onFilterGenreChange}
                />
              </div>

              <div>
                <label htmlFor="library-sheet-year-filter" className="block text-sm font-medium text-white mb-2">
                  {t('year')}
                </label>
                <select
                  id="library-sheet-year-filter"
                  value={filterYear ?? ''}
                  onChange={(e) => onFilterYearChange(e.target.value === '' ? null : Number(e.target.value))}
                  style={{ colorScheme: 'dark' }}
                  className={`w-full ${selectClassName}`}
                >
                  <option value="">{t('allYears')}</option>
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <h3 className="text-sm font-medium text-white mb-2">{t('yourRating')}</h3>
                <div className="space-y-3">
                  <div>
                    <label htmlFor="library-sheet-min-personal-filter" className="block text-xs text-foreground/60 mb-1">
                      {t('yourRating')}
                    </label>
                    <select
                      id="library-sheet-min-personal-filter"
                      value={minPersonalRating ?? ''}
                      onChange={(e) => onMinPersonalRatingChange(e.target.value === '' ? null : Number(e.target.value))}
                      style={{ colorScheme: 'dark' }}
                      className={`w-full ${selectClassName}`}
                    >
                      <option value="">{t('allRatings')}</option>
                      {[3, 4, 5].map((value) => (
                        <option key={value} value={value}>
                          {value}+
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="library-sheet-min-tmdb-filter" className="block text-xs text-foreground/60 mb-1">
                      {t('minTmdbRating')}
                    </label>
                    <select
                      id="library-sheet-min-tmdb-filter"
                      value={minTmdbRating ?? ''}
                      onChange={(e) => onMinTmdbRatingChange(e.target.value === '' ? null : Number(e.target.value))}
                      style={{ colorScheme: 'dark' }}
                      className={`w-full ${selectClassName}`}
                    >
                      <option value="">{t('allRatings')}</option>
                      {[6, 7, 8].map((value) => (
                        <option key={value} value={value}>
                          {value}+
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-white mb-1">{t('sortBy')}</legend>
                {sortOptions.map((option) => (
                  <label
                    key={option.value}
                    className="flex min-h-11 cursor-pointer items-center gap-3 px-2 text-sm text-foreground/80"
                  >
                    <input
                      type="radio"
                      name="library-sheet-sort"
                      checked={sortBy === option.value}
                      onChange={() => onSortByChange(option.value)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </fieldset>
            </div>

            <div className="sticky bottom-0 flex items-center justify-between border-t border-border bg-background px-4 py-3">
              <span
                className={`text-sm text-foreground/50 transition-opacity ${
                  isRefiltering ? 'opacity-50' : ''
                }`}
              >
                {t('resultsCount', { count: resultTotal })}
              </span>
              <button
                type="button"
                onClick={closeSheet}
                className="min-h-11 px-4 rounded-lg bg-primary text-white text-sm font-medium transition-colors hover:bg-primary/90"
              >
                {t('done')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
