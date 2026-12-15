'use client';

import {useCallback, useState} from 'react';
import {useSession} from 'next-auth/react';
import {useTranslations} from 'next-intl';
import PersonalRating from './PersonalRating';
import UserNotes from './UserNotes';
import {useAnnotationContext, type AnnotationData} from './AnnotationProvider';

type AnnotationPanelProps = {
  entityType: 'MOVIE' | 'TV' | 'PERSON';
  entityId: number;
};

// Annotation state comes from AnnotationProvider (wraps both detail pages);
// unwrapped renders null, matching the logged-out render.
export default function AnnotationPanel({entityType, entityId}: AnnotationPanelProps) {
  const ctx = useAnnotationContext();
  const {status} = useSession();
  const t = useTranslations('annotation');
  const ctxPatchAnnotation = ctx?.patchAnnotation;
  const ctxSetAnnotationData = ctx?.setAnnotationData;

  // Date-input value is YYYY-MM-DD; the API stores a full ISO timestamp.
  // Slicing the stored ISO string keeps the UTC calendar date as saved.
  const serverWatchDate = ctx?.annotation?.watchDate ? ctx.annotation.watchDate.slice(0, 10) : '';
  const [watchDateValue, setWatchDateValue] = useState(serverWatchDate);
  // Sync when the parent value arrives after mount or changes (render-time
  // adjustment, same pattern as PersonalRating/UserNotes).
  const [prevServerWatchDate, setPrevServerWatchDate] = useState(serverWatchDate);
  if (prevServerWatchDate !== serverWatchDate) {
    setPrevServerWatchDate(serverWatchDate);
    setWatchDateValue(serverWatchDate);
  }
  const [isSavingDate, setIsSavingDate] = useState(false);
  const [dateSaveError, setDateSaveError] = useState(false);

  const handleRatingChange = useCallback((rating: number | null) => {
    ctxPatchAnnotation?.({personalRating: rating});
  }, [ctxPatchAnnotation]);

  const handleNotesChange = useCallback((notes: string | null) => {
    ctxPatchAnnotation?.({notes});
  }, [ctxPatchAnnotation]);

  const handleAnnotationSaved = useCallback((data: AnnotationData) => {
    ctxSetAnnotationData?.(data);
  }, [ctxSetAnnotationData]);

  const saveWatchDate = useCallback(async (value: string) => {
    const iso = value ? `${value}T00:00:00.000Z` : null;
    setIsSavingDate(true);
    setDateSaveError(false);
    try {
      const res = await fetch('/api/annotations', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({entityType, entityId, watchDate: iso}),
      });
      if (!res.ok) throw new Error('Failed to save watch date');
      const data = await res.json().catch(() => null);
      if (data) {
        handleAnnotationSaved(data as AnnotationData);
      } else {
        ctxPatchAnnotation?.({watchDate: iso});
      }
    } catch {
      // Revert the input to the last saved date; never claim it saved.
      setWatchDateValue(serverWatchDate);
      setDateSaveError(true);
    } finally {
      setIsSavingDate(false);
    }
  }, [entityType, entityId, serverWatchDate, handleAnnotationSaved, ctxPatchAnnotation]);

  const handleWatchDateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setWatchDateValue(value);
    saveWatchDate(value);
  }, [saveWatchDate]);

  const handleClearWatchDate = useCallback(() => {
    setWatchDateValue('');
    saveWatchDate('');
  }, [saveWatchDate]);

  if (!ctx) return null;

  if (status === 'loading' || ctx.isLoading) {
    return (
      <div className="bg-surface rounded-lg border border-border p-6 space-y-4">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-foreground/10 rounded w-1/3" />
          <div className="h-10 bg-foreground/10 rounded" />
          <div className="h-16 bg-foreground/10 rounded" />
        </div>
      </div>
    );
  }

  if (status !== 'authenticated') {
    return null;
  }

  if (ctx.error) {
    return (
      <div className="bg-surface rounded-lg border border-border p-6">
        <p className="text-sm text-red-400">{ctx.error}</p>
      </div>
    );
  }

  const annotation = ctx.annotation;

  return (
    <div className="bg-surface rounded-lg border border-border p-6 space-y-5">
      <PersonalRating
        entityType={entityType}
        entityId={entityId}
        initialRating={annotation?.personalRating ?? null}
        onRatingChange={handleRatingChange}
        onAnnotationSaved={handleAnnotationSaved}
      />

      <div>
        <span className="block text-xs font-semibold text-foreground/50 uppercase tracking-wider mb-2">
          {t('watchDate')}
        </span>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={watchDateValue}
            disabled={isSavingDate}
            onChange={handleWatchDateChange}
            aria-label={t('watchDate')}
            className="flex-1 min-w-0 px-3 py-2.5 rounded-lg border border-border bg-surface text-sm
              text-foreground/90 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30
              [color-scheme:dark] disabled:opacity-50"
          />
          {watchDateValue && (
            <button
              type="button"
              onClick={handleClearWatchDate}
              disabled={isSavingDate}
              className="text-xs text-foreground/40 hover:text-foreground/70 transition-colors shrink-0 disabled:opacity-50"
            >
              {t('clearDate')}
            </button>
          )}
        </div>
        {dateSaveError && (
          <p role="alert" className="mt-2 text-sm text-red-400">
            {t('saveFailed')}
          </p>
        )}
      </div>

      <UserNotes
        entityType={entityType}
        entityId={entityId}
        initialNotes={annotation?.notes ?? ''}
        onNotesChange={handleNotesChange}
        onAnnotationSaved={handleAnnotationSaved}
      />
    </div>
  );
}
