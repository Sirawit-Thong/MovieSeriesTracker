'use client';

import { useState, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';

export type LibraryGenre = {
  id: number;
  name: string;
  count: number;
};

type GenreFilterProps = {
  genres: LibraryGenre[];
  value: number[];
  onChange: (ids: number[]) => void;
  label?: string;
  variant?: 'dropdown' | 'inline';
};

// Separate component (mirroring CountryFilter) so the mobile sheet and the
// desktop toolbar share one multi-select implementation and panel behaviour.
export default function GenreFilter({
  genres,
  value,
  onChange,
  label,
  variant = 'dropdown',
}: GenreFilterProps) {
  const t = useTranslations('Library');
  const displayLabel = label ?? t('genre');
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const toggle = (id: number) => {
    if (value.includes(id)) {
      onChange(value.filter((v) => v !== id));
    } else {
      onChange([...value, id]);
    }
  };

  const selectedCount = value.length;

  const genreList = (
    <div className="max-h-64 overflow-y-auto">
      {genres.length === 0 ? (
        <div className="px-3 py-4 text-sm text-foreground/40 text-center">{t('noGenres')}</div>
      ) : (
        genres.map((g) => {
          const checked = value.includes(g.id);
          return (
            <button
              key={g.id}
              type="button"
              aria-pressed={checked}
              onClick={() => toggle(g.id)}
              className={`w-full flex min-h-11 items-center gap-2 px-3 text-sm text-left transition-colors ${
                checked
                  ? 'bg-primary/10 text-primary'
                  : 'text-foreground/70 hover:bg-surface-hover hover:text-white'
              }`}
            >
              <span
                className={`flex-shrink-0 w-4 h-4 rounded border transition-colors flex items-center justify-center ${
                  checked ? 'bg-primary border-primary' : 'border-border bg-background'
                }`}
              >
                {checked && (
                  <svg
                    className="w-3 h-3 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                )}
              </span>
              <span className="truncate">{g.name}</span>
              {g.count > 0 && (
                <span className="ml-auto flex-shrink-0 text-[10px] text-foreground/30 tabular-nums">
                  {g.count}
                </span>
              )}
            </button>
          );
        })
      )}
    </div>
  );

  const clearFooter = selectedCount > 0 && (
    <div className="p-2 border-t border-border">
      <button
        type="button"
        onClick={() => onChange([])}
        className="w-full min-h-11 px-3 py-1.5 text-xs text-foreground/50 hover:text-red-400 transition-colors rounded-lg hover:bg-red-400/10"
      >
        {t('clearFilters')}
      </button>
    </div>
  );

  if (variant === 'inline') {
    return (
      <div>
        {genreList}
        {clearFooter}
      </div>
    );
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-11 items-center gap-2 px-3 text-sm rounded-lg border transition-colors ${
          selectedCount > 0
            ? 'bg-primary/20 border-primary/50 text-primary'
            : 'bg-surface border-border text-foreground/70 hover:text-white hover:bg-surface-hover'
        }`}
      >
        {displayLabel}
        {selectedCount > 0 && (
          <span className="bg-primary text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
            {selectedCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-50 mt-2 w-64 bg-surface border border-border rounded-xl shadow-xl overflow-hidden">
          {genreList}
          {clearFooter}
        </div>
      )}
    </div>
  );
}
