'use client';

import {useCallback} from 'react';
import {useSession} from 'next-auth/react';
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
  const ctxPatchAnnotation = ctx?.patchAnnotation;
  const ctxSetAnnotationData = ctx?.setAnnotationData;

  const handleRatingChange = useCallback((rating: number | null) => {
    ctxPatchAnnotation?.({personalRating: rating});
  }, [ctxPatchAnnotation]);

  const handleNotesChange = useCallback((notes: string | null) => {
    ctxPatchAnnotation?.({notes});
  }, [ctxPatchAnnotation]);

  const handleAnnotationSaved = useCallback((data: AnnotationData) => {
    ctxSetAnnotationData?.(data);
  }, [ctxSetAnnotationData]);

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
