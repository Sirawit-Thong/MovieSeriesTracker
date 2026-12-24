'use client';

import { useRouter, usePathname } from '@/i18n/navigation';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import CountryFilter from '@/components/media/CountryFilter';
import { getDisplayName } from '@/lib/i18n/country-names';
import { useEffect, useMemo, useState } from 'react';

type Country = {
  iso31661: string;
  name: string;
  movieCount: number;
  tvCount: number;
  totalCount: number;
};

type MediaFilterBarProps = {
  countries: Country[];
  basePath: string;
};

export default function MediaFilterBar({ countries, basePath: _basePath }: MediaFilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const tCountry = useTranslations('CountryFilter');
  const tCommon = useTranslations('Common');
  const tLibrary = useTranslations('Library');

  const selectedCountries = searchParams.getAll('country');
  const rawSort = searchParams.get('sort');
  const selectedSort =
    rawSort === 'rating' || rawSort === 'year' || rawSort === 'title' ? rawSort : 'popularity';
  const rawYear = Number(searchParams.get('year'));
  const selectedYear =
    Number.isInteger(rawYear) && rawYear >= 1800 && rawYear <= 2100 ? String(rawYear) : '';
  const rawMinRatingValue = Number(searchParams.get('minRating'));
  const selectedMinRating =
    Number.isFinite(rawMinRatingValue) && rawMinRatingValue >= 0 && rawMinRatingValue <= 10
      ? String(rawMinRatingValue)
      : '';
  const extraMinRatingOption =
    selectedMinRating && !['6', '7', '8'].includes(selectedMinRating) ? selectedMinRating : null;
  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 61 }, (_, i) => currentYear - i);
  }, []);

  const updateListParams = (updates: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('page');
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const qs = params.toString();
    router.push(`${pathname}${qs ? `?${qs}` : ''}`);
  };

  // Top 5 countries by count (excluding already-selected ones from the quick list)
  const topCountries = useMemo(() => {
    return countries
      .filter((c) => c.totalCount > 0 && !selectedCountries.includes(c.iso31661))
      .slice(0, 5);
  }, [countries, selectedCountries]);

  const updateCountries = (codes: string[]) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('country');
    params.delete('page');
    codes.forEach((c) => params.append('country', c));
    const qs = params.toString();
    router.push(`${pathname}${qs ? `?${qs}` : ''}`);
    try {
      localStorage.setItem(
        'media-country-filter',
        JSON.stringify({
          codes,
          path: pathname,
        }),
      );
    } catch {}
  };

  const removeCountry = (code: string) => {
    updateCountries(selectedCountries.filter((c) => c !== code));
  };

  const addCountry = (code: string) => {
    updateCountries([...selectedCountries, code]);
  };

  const countryMap = new Map(countries.map((c: Country) => [c.iso31661, c.name]));

  // Filters collapse behind a toggle below lg (mobile/tablet); on lg the
  // panel is always visible regardless of toggle state.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilterCount =
    selectedCountries.length +
    (selectedSort !== 'popularity' ? 1 : 0) +
    (selectedYear ? 1 : 0) +
    (selectedMinRating ? 1 : 0);

  // Lock body scroll and allow Escape to close while the <lg sheet is open.
  useEffect(() => {
    if (!filtersOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  const selectClassName =
    'px-3 py-1.5 text-sm rounded-lg border border-border bg-surface text-foreground focus:outline-none focus:border-primary/50 transition-colors';

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => setFiltersOpen((v) => !v)}
        aria-expanded={filtersOpen}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-surface-hover lg:hidden"
      >
        {tLibrary('filters')}
        {activeFilterCount > 0 && (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white">
            {activeFilterCount}
          </span>
        )}
      </button>
      {filtersOpen && (
        <button
          type="button"
          aria-label={tLibrary('filters')}
          onClick={() => setFiltersOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}
      <div
        className={
          filtersOpen
            ? 'fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-border bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:left-0 md:top-0 md:h-full md:max-h-none md:w-[340px] md:rounded-none md:border-r lg:static lg:max-h-none lg:w-auto lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0'
            : 'hidden lg:block'
        }
      >
        <div className="mb-3 flex items-center justify-between lg:hidden">
          <span className="font-semibold text-foreground">{tLibrary('filters')}</span>
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            aria-label={tCommon('close')}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-foreground/70 hover:text-white"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CountryFilter
            countries={countries}
            value={selectedCountries}
            onChange={updateCountries}
            label={tCountry('label')}
          />
          {selectedCountries.map((code) => {
            const englishName = countryMap.get(code) ?? code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => removeCountry(code)}
                className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-full bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 transition-colors"
              >
                {getDisplayName(code, englishName, locale)}
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <div className="flex items-center gap-2">
            <label htmlFor="listing-sort-filter" className="text-sm text-foreground/70">
              {tCommon('sortBy')}
            </label>
            <select
              id="listing-sort-filter"
              value={selectedSort}
              onChange={(e) =>
                updateListParams({ sort: e.target.value === 'popularity' ? '' : e.target.value })
              }
              className={selectClassName}
            >
              <option value="popularity">{tCommon('sortPopularity')}</option>
              <option value="rating">{tCommon('sortRating')}</option>
              <option value="year">{tCommon('sortYear')}</option>
              <option value="title">{tCommon('sortTitle')}</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="listing-year-filter" className="text-sm text-foreground/70">
              {tCommon('year')}
            </label>
            <select
              id="listing-year-filter"
              value={selectedYear}
              onChange={(e) => updateListParams({ year: e.target.value })}
              className={selectClassName}
            >
              <option value="">{tCommon('allYears')}</option>
              {selectedYear && !yearOptions.includes(Number(selectedYear)) && (
                <option value={selectedYear}>{selectedYear}</option>
              )}
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="listing-min-rating-filter" className="text-sm text-foreground/70">
              {tCommon('minRating')}
            </label>
            <select
              id="listing-min-rating-filter"
              value={selectedMinRating}
              onChange={(e) => updateListParams({ minRating: e.target.value })}
              className={selectClassName}
            >
              <option value="">{tCommon('anyRating')}</option>
              {extraMinRatingOption && (
                <option value={extraMinRatingOption}>{extraMinRatingOption}+</option>
              )}
              {[6, 7, 8].map((value) => (
                <option key={value} value={value}>
                  {value}+
                </option>
              ))}
            </select>
          </div>
        </div>
        {topCountries.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {topCountries.map((c) => (
              <button
                key={c.iso31661}
                type="button"
                onClick={() => addCountry(c.iso31661)}
                className="px-2 py-0.5 text-[11px] rounded-full border border-border text-foreground/50 hover:text-primary hover:border-primary/30 hover:bg-primary/5 transition-colors"
              >
                + {getDisplayName(c.iso31661, c.name, locale)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
