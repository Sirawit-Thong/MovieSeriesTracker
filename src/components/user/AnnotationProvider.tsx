'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';

export type AnnotationData = {
  id: number;
  entityType: string;
  entityId: number;
  watchStatus: string | null;
  personalRating: number | null;
  currentEpisode: number | null;
  totalEpisodes: number | null;
  notes: string | null;
  watchDate: string | null;
  createdAt: string;
  updatedAt: string;
};

type AnnotationContextValue = {
  entityType: 'MOVIE' | 'TV' | 'PERSON';
  entityId: number;
  annotation: AnnotationData | null;
  isLoading: boolean;
  error: string | null;
  setAnnotationData: (next: AnnotationData | null) => void;
  patchAnnotation: (patch: Partial<AnnotationData>) => void;
};

const AnnotationContext = createContext<AnnotationContextValue | null>(null);

export function useAnnotationContext(): AnnotationContextValue | null {
  return useContext(AnnotationContext);
}

type AnnotationProviderProps = {
  entityType: 'MOVIE' | 'TV' | 'PERSON';
  entityId: number;
  children: ReactNode;
};

/**
 * Owns the single annotation fetch + state for a detail page, shared by
 * AddToLibraryButton and AnnotationPanel so edits via either stay in sync
 * without a reload. Both consumers require this provider and render null
 * when unwrapped.
 */
export default function AnnotationProvider({
  entityType,
  entityId,
  children,
}: AnnotationProviderProps) {
  const { status } = useSession();
  const t = useTranslations('annotation');
  const [annotation, setAnnotation] = useState<AnnotationData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped by every setAnnotationData call: an initial GET that resolves
  // after a local mutation (e.g. an episode toggle) must not overwrite
  // the newer state with its stale payload.
  const seqRef = useRef(0);

  // Render-time reset when the entity changes (React-sanctioned pattern,
  // same as AddToLibraryButton's session adjustment).
  const entityKey = `${entityType}:${entityId}`;
  const [prevEntityKey, setPrevEntityKey] = useState(entityKey);
  if (prevEntityKey !== entityKey) {
    setPrevEntityKey(entityKey);
    setAnnotation(null);
    setLoaded(false);
    setError(null);
  }

  useEffect(() => {
    if (status !== 'authenticated') return;
    let cancelled = false;
    const fetchSeq = seqRef.current;

    async function fetchAnnotation() {
      try {
        const res = await fetch(`/api/annotations?entityType=${entityType}&entityId=${entityId}`);
        if (!res.ok) throw new Error('Failed to fetch annotation');
        const data = await res.json();
        if (!cancelled && seqRef.current === fetchSeq) {
          setAnnotation(data);
          setError(null);
          setLoaded(true);
        }
      } catch {
        if (!cancelled && seqRef.current === fetchSeq) {
          setError(t('loadFailed'));
          setLoaded(true);
        }
      }
    }

    fetchAnnotation();
    return () => {
      cancelled = true;
    };
  }, [status, entityType, entityId, t]);

  const setAnnotationData = useCallback((next: AnnotationData | null) => {
    seqRef.current += 1;
    setAnnotation(next);
    setError(null);
    setLoaded(true);
  }, []);

  const patchAnnotation = useCallback((patch: Partial<AnnotationData>) => {
    setAnnotation((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const value = useMemo<AnnotationContextValue>(
    () => ({
      entityType,
      entityId,
      annotation,
      isLoading: status === 'loading' || (status === 'authenticated' && !loaded),
      error,
      setAnnotationData,
      patchAnnotation,
    }),
    [entityType, entityId, annotation, status, loaded, error, setAnnotationData, patchAnnotation],
  );

  return <AnnotationContext.Provider value={value}>{children}</AnnotationContext.Provider>;
}
