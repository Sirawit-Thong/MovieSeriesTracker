'use client';

import {useState} from 'react';
import TmdbImage from '@/components/ui/TmdbImage';
import {useTranslations} from 'next-intl';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export type Episode = {
  id: number;
  tmdbId: number;
  airDate: string | null;
  episodeNumber: number;
  name: string;
  overview: string | null;
  stillPath: string | null;
  seasonNumber: number;
  voteAverage: number | null;
};

type EpisodeListProps = {
  episodes: Episode[];
  watchedKeys?: ReadonlySet<string>;
  pendingKeys?: ReadonlySet<string>;
  showWatchToggle?: boolean;
  toggleError?: boolean;
  onToggleEpisode?: (episode: Episode) => void;
};

const EMPTY_KEYS: ReadonlySet<string> = new Set();

export default function EpisodeList({
  episodes,
  watchedKeys = EMPTY_KEYS,
  pendingKeys = EMPTY_KEYS,
  showWatchToggle = false,
  toggleError = false,
  onToggleEpisode,
}: EpisodeListProps) {
  const t = useTranslations('Tv');

  if (!episodes || episodes.length === 0) {
    return (
      <p className="text-sm text-foreground/40 italic py-4">
        {t('noEpisodes')}
      </p>
    );
  }

  return (
    <div className="space-y-3 py-2">
      {toggleError && (
        <p role="alert" className="text-sm text-red-400">
          {t('episodeUpdateFailed')}
        </p>
      )}
      {episodes.map((ep) => {
        const key = `${ep.seasonNumber}:${ep.episodeNumber}`;
        return (
          <EpisodeCard
            key={ep.id}
            episode={ep}
            t={t}
            watched={watchedKeys.has(key)}
            pending={pendingKeys.has(key)}
            onToggleEpisode={showWatchToggle ? onToggleEpisode : undefined}
          />
        );
      })}
    </div>
  );
}

function EpisodeCard({
  episode,
  t,
  watched = false,
  pending = false,
  onToggleEpisode,
}: {
  episode: Episode;
  t: ReturnType<typeof useTranslations>;
  watched?: boolean;
  pending?: boolean;
  onToggleEpisode?: (episode: Episode) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const stillSrc = episode.stillPath
    ? `${TMDB_IMAGE_BASE}/w300${episode.stillPath}`
    : null;

  const rating =
    episode.voteAverage !== null
      ? episode.voteAverage.toFixed(1)
      : null;

  const hasOverview = episode.overview && episode.overview.length > 0;

  return (
    <div className="flex gap-3 bg-surface/50 rounded-lg p-3 border border-border/50">
      <div className="relative flex-shrink-0 w-[120px] md:w-[160px] aspect-video rounded overflow-hidden bg-muted">
        {stillSrc ? (
<TmdbImage 
            src={stillSrc}
            alt={`E${episode.episodeNumber} - ${episode.name}`}
            fill
            sizes="(max-width: 768px) 120px, 160px"
            className="object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-foreground/30">
            E{episode.episodeNumber}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-foreground/50">
              {t('episode')} {episode.episodeNumber}
            </p>
            <h4 className="text-sm font-medium text-foreground/90 line-clamp-1">
              {episode.name}
            </h4>
          </div>
          {rating && (
            <span className="flex items-center gap-1 text-xs font-semibold text-yellow-400 flex-shrink-0">
              <svg className="w-3 h-3 fill-current" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
              {rating}
            </span>
          )}
          {onToggleEpisode && (
            <button
              type="button"
              aria-pressed={watched}
              aria-label={t(watched ? 'unwatchEpisode' : 'watchEpisode', {
                episode: episode.episodeNumber,
                title: episode.name,
              })}
              disabled={pending}
              onClick={() => onToggleEpisode(episode)}
              className={`flex min-h-11 min-w-11 flex-shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
                watched
                  ? 'bg-primary/20 border-primary/50 text-primary'
                  : 'border-border text-foreground/50 hover:text-primary hover:border-primary/50'
              }`}
            >
              {watched ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" strokeWidth={2} />
                </svg>
              )}
            </button>
          )}
        </div>

        {episode.airDate && (
          <p className="text-xs text-foreground/40 mt-1">{episode.airDate}</p>
        )}

        {hasOverview && (
          <div className="mt-1.5">
            <p
              className={`text-xs text-foreground/60 leading-relaxed ${
                expanded ? '' : 'line-clamp-2'
              }`}
            >
              {episode.overview}
            </p>
            {episode.overview!.length > 120 && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="text-xs text-primary hover:text-primary-hover mt-1 transition-colors"
              >
                {expanded ? t('showLess') : t('showMore')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
