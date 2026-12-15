'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';

type WatchlistItemRef = {
  entityType: string;
  /** Internal DB entity ID (matches the items route contract, not TMDB ID). */
  entityId: number;
};

type WatchlistSummary = {
  id: number;
  name: string;
  description: string | null;
  itemCount?: number;
  items?: WatchlistItemRef[];
};

type AddToWatchlistButtonProps = {
  entityType: 'MOVIE' | 'TV' | 'PERSON';
  /** Internal DB entity ID (the movie/TV/person id from our database). */
  entityId: number;
};

export default function AddToWatchlistButton({ entityType, entityId }: AddToWatchlistButtonProps) {
  const t = useTranslations('Watchlist');
  const tCommon = useTranslations('Common');
  const { data: session } = useSession();

  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<WatchlistSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<'update' | 'create' | null>(null);
  const [newName, setNewName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const fetchLists = useCallback(async () => {
    setIsLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetch('/api/watchlists');
      if (!res.ok) throw new Error('Failed to load watchlists');
      const data = (await res.json()) as WatchlistSummary[];
      setLists(data);
      setLoaded(true);
    } catch {
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch is triggered from the open click (not an effect) so the
  // loading-state updates stay in the event handler.
  const handleToggleOpen = useCallback(() => {
    const next = !open;
    setOpen(next);
    if (next && !loaded && !isLoading) {
      fetchLists();
    }
  }, [open, loaded, isLoading, fetchLists]);

  // Outside-click (Header user-menu pattern) and Esc close; Esc returns
  // focus to the trigger so keyboard users are not stranded.
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const isMember = useCallback(
    (list: WatchlistSummary) =>
      (list.items ?? []).some((i) => i.entityType === entityType && i.entityId === entityId),
    [entityType, entityId],
  );

  // Adopt the server's membership truth without claiming a failed write
  // succeeded: 409 on add / 404 on remove mean the row already matches the
  // requested state, so local state may safely converge to it.
  const applyMembership = useCallback(
    (listId: number, member: boolean) => {
      setLists((prev) =>
        prev.map((list) => {
          if (list.id !== listId) return list;
          const rest = (list.items ?? []).filter(
            (i) => !(i.entityType === entityType && i.entityId === entityId),
          );
          const items = member ? [...rest, { entityType, entityId }] : rest;
          return { ...list, items, itemCount: items.length };
        }),
      );
    },
    [entityType, entityId],
  );

  const toggleList = useCallback(
    async (list: WatchlistSummary) => {
      const member = isMember(list);
      setBusyId(list.id);
      setError(null);
      try {
        if (!member) {
          const res = await fetch(`/api/watchlists/${list.id}/items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entityType, entityId }),
          });
          if (res.ok || res.status === 409) {
            applyMembership(list.id, true);
          } else {
            setError('update');
          }
        } else {
          const params = new URLSearchParams({ entityType, entityId: String(entityId) });
          const res = await fetch(`/api/watchlists/${list.id}/items?${params}`, {
            method: 'DELETE',
          });
          if (res.ok || res.status === 404) {
            applyMembership(list.id, false);
          } else {
            setError('update');
          }
        }
      } catch {
        // No local change was made, so the checkbox state stays honest.
        setError('update');
      } finally {
        setBusyId(null);
      }
    },
    [entityType, entityId, isMember, applyMembership],
  );

  const createAndAdd = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const name = newName.trim();
      if (!name || isCreating) return;
      setIsCreating(true);
      setError(null);
      let createdId: number | null = null;
      try {
        const res = await fetch('/api/watchlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        if (!res.ok) throw new Error('Failed to create watchlist');
        const created = (await res.json()) as WatchlistSummary;
        createdId = created.id;
        const newList: WatchlistSummary = { ...created, itemCount: 0, items: [] };
        setLists((prev) => [newList, ...prev]);

        const itemRes = await fetch(`/api/watchlists/${created.id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entityType, entityId }),
        });
        if (itemRes.ok || itemRes.status === 409) {
          applyMembership(created.id, true);
          setNewName('');
        } else {
          // The list exists and is listed (unchecked); only the add failed.
          setError('update');
        }
      } catch {
        setError(createdId === null ? 'create' : 'update');
      } finally {
        setIsCreating(false);
      }
    },
    [newName, isCreating, entityType, entityId, applyMembership],
  );

  if (!session?.user) return null;

  const memberCount = lists.filter(isMember).length;

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex items-center gap-2 px-4 py-2.5 bg-surface hover:bg-surface-hover border border-border text-foreground/80 hover:text-white text-sm font-medium rounded-lg transition-colors"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
          />
        </svg>
        {t('addToWatchlist')}
        {memberCount > 0 && (
          <span className="flex items-center justify-center min-w-5 h-5 px-1 text-xs font-semibold bg-green-500/20 text-green-400 rounded-full">
            {memberCount}
          </span>
        )}
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('addToWatchlist')}
          className="absolute bottom-full left-0 mb-2 w-64 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-lg shadow-xl z-50 overflow-hidden"
        >
          {isLoading ? (
            <p className="px-3 py-2.5 text-sm text-foreground/50">{tCommon('loading')}</p>
          ) : loadFailed ? (
            <div className="px-3 py-2.5">
              <p role="alert" className="text-sm text-red-400">
                {t('loadFailed')}
              </p>
              <button
                type="button"
                onClick={fetchLists}
                className="mt-1.5 text-sm text-primary hover:text-primary-hover transition-colors"
              >
                {tCommon('tryAgain')}
              </button>
            </div>
          ) : (
            <>
              <div className="max-h-56 overflow-y-auto p-1">
                {lists.length === 0 ? (
                  <p className="px-2 py-2 text-sm text-foreground/50">{t('empty')}</p>
                ) : (
                  lists.map((list) => (
                    <label
                      key={list.id}
                      className="flex items-center gap-2 px-2 py-2 text-sm rounded-md text-foreground/80 hover:bg-surface-hover cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={isMember(list)}
                        disabled={busyId === list.id}
                        onChange={() => toggleList(list)}
                        className="h-4 w-4 shrink-0 accent-green-500 disabled:opacity-50"
                      />
                      <span className="flex-1 truncate">{list.name}</span>
                      {busyId === list.id && (
                        <svg
                          className="w-3.5 h-3.5 animate-spin text-foreground/40"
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
                      )}
                    </label>
                  ))
                )}
              </div>

              <div className="border-t border-border p-2">
                <p className="text-xs font-semibold text-foreground/50 uppercase tracking-wider mb-1.5">
                  {t('createNew')}
                </p>
                <form onSubmit={createAndAdd} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t('watchlistNamePlaceholder')}
                    aria-label={t('name')}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-sm bg-background border border-border rounded-md text-foreground placeholder:text-foreground/30 focus:outline-none focus:border-primary/50"
                  />
                  <button
                    type="submit"
                    disabled={!newName.trim() || isCreating}
                    className="px-3 py-1.5 text-sm font-medium bg-primary hover:bg-primary-hover text-white rounded-md transition-colors disabled:opacity-50 shrink-0"
                  >
                    {t('create')}
                  </button>
                </form>
              </div>

              {error && (
                <p role="alert" className="px-3 py-2 text-xs text-red-400 border-t border-border">
                  {error === 'create' ? t('createFailed') : t('updateFailed')}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
