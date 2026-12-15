'use client';

import {useState, useEffect, useCallback} from 'react';
import {useSession} from 'next-auth/react';
import {useTranslations} from 'next-intl';
import PersonalRating from './PersonalRating';
import UserNotes from './UserNotes';
import {useAnnotationContext, type AnnotationData} from './AnnotationProvider';

type AnnotationPanelProps = {
  entityType: 'MOVIE' | 'TV' | 'PERSON';
  entityId: number;
};

export default function AnnotationPanel({entityType, entityId}: AnnotationPanelProps) {
  const ctx = useAnnotationContext();
  const t = useTranslations('annotation');
  const hasCtx = ctx !== null;
  const ctxPatchAnnotation = ctx?.patchAnnotation;
  const ctxSetAnnotationData = ctx?.setAnnotationData;

  const [localAnnotation, setLocalAnnotation] = useState<AnnotationData | null>(null);
  const [localLoaded, setLocalLoaded] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const {status} = useSession();

  // Fallback standalone fetch — only when no AnnotationProvider wraps this panel.
  useEffect(() => {
    if (hasCtx || status !== 'authenticated') return;
    let cancelled = false;

    async function fetchAnnotation() {
      try {
        const res = await fetch(
          `/api/annotations?entityType=${entityType}&entityId=${entityId}`
        );
        if (!res.ok) throw new Error('Failed to fetch annotation');
        const data = await res.json();
        if (!cancelled) {
          setLocalAnnotation(data);
          setLocalError(null);
          setLocalLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setLocalError(t('loadFailed'));
          setLocalLoaded(true);
        }
      }
    }

    fetchAnnotation();
    return () => { cancelled = true; };
  }, [hasCtx, status, entityType, entityId, t]);

  const handleRatingChange = useCallback((rating: number | null) => {
    setLocalAnnotation((prev) =>
      prev ? {...prev, personalRating: rating} : prev
    );
    ctxPatchAnnotation?.({personalRating: rating});
  }, [ctxPatchAnnotation]);

  const handleNotesChange = useCallback((notes: string | null) => {
    setLocalAnnotation((prev) =>
      prev ? {...prev, notes} : prev
    );
    ctxPatchAnnotation?.({notes});
  }, [ctxPatchAnnotation]);

  const handleAnnotationSaved = useCallback((data: AnnotationData) => {
    setLocalAnnotation(data);
    ctxSetAnnotationData?.(data);
  }, [ctxSetAnnotationData]);

  const annotation = ctx ? ctx.annotation : localAnnotation;
  const error = ctx ? ctx.error : localError;
  const isPanelLoading =
    status === 'loading' ||
    (ctx ? ctx.isLoading : status === 'authenticated' && !localLoaded);

  if (isPanelLoading) {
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

  if (error) {
    return (
      <div className="bg-surface rounded-lg border border-border p-6">
        <p className="text-sm text-red-400">{error}</p>
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-lg border border-border p-6 space-y-5">
      <PersonalRating
        entityType={entityType}
        entityId={entityId}
        initialRating={annotation?.personalRating ?? null}
        onRatingChange={handleRatingChange}
        onAnnotationSaved={handleAnnotationSaved}
      />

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
