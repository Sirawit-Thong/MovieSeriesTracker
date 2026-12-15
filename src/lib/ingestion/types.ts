

export type SyncStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface SyncProgress {
  current: number;
  total: number;
  entity: string;
  status: SyncStatus;
  phase?: string;
  message?: string;
}


export interface SyncResult {
  success: boolean;
  /** List of errors encountered during sync (non-fatal per-item errors) */
  errors: SyncError[];
  duration: number;
  moviesProcessed?: number;
  cancelled?: boolean;
}

export interface SyncError {
  tmdbId: number;
  entity: string;
  message: string;
  timestamp: Date;
  type?: string;
}


export interface SyncOptions {
  /** Maximum number of items to sync (0 = unlimited) */
  limit: number;
  language: string;
  fullSync: boolean;
  maxPages?: number;
  /** Called between batches; return true to stop the sync early */
  shouldStop?: () => Promise<boolean>;
}

export const DEFAULT_SYNC_OPTIONS: SyncOptions = {
  limit: 0,
  language: 'en-US',
  fullSync: true,
};
