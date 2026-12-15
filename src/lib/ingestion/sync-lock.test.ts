import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  acquireSyncLock,
  isLockConflict,
  isSyncLockExpired,
  normalizeEntity,
  requestSyncCancellation,
  isSyncCancellationRequested,
  touchSyncHeartbeat,
  markStaleSyncsStopped,
} from './sync-lock';

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock('../db', () => ({
  default: {
    syncLog: {
      findFirst: mocks.findFirst,
      updateMany: mocks.updateMany,
      findUnique: mocks.findUnique,
      update: mocks.update,
      findMany: mocks.findMany,
      create: mocks.create,
    },
  },
}));

describe('sync lock conflict detection', () => {
  it('conflicts when the active lock is all', () => {
    expect(isLockConflict('all', 'movie')).toBe(true);
  });

  it('conflicts when the new lock is all', () => {
    expect(isLockConflict('movie', 'all')).toBe(true);
  });

  it('conflicts when both sides are all', () => {
    expect(isLockConflict('all', 'all')).toBe(true);
  });

  it('conflicts on the same entity', () => {
    expect(isLockConflict('movie', 'movie')).toBe(true);
  });

  it('does not conflict on different entities', () => {
    expect(isLockConflict('movie', 'tv')).toBe(false);
  });

  it('conflicts for legacy aliased entities after normalization', () => {
    expect(isLockConflict(normalizeEntity('movies'), normalizeEntity('movie'))).toBe(true);
  });
});

describe('sync lock entity normalization', () => {
  it('maps movies to movie', () => {
    expect(normalizeEntity('movies')).toBe('movie');
  });

  it('maps persons to person', () => {
    expect(normalizeEntity('persons')).toBe('person');
  });

  it('keeps tv unchanged', () => {
    expect(normalizeEntity('tv')).toBe('tv');
  });

  it('keeps all unchanged', () => {
    expect(normalizeEntity('all')).toBe('all');
  });
});

describe('sync lock staleness', () => {
  it('expires locks older than 30 minutes', () => {
    const createdAt = new Date(Date.now() - 31 * 60 * 1000);
    expect(isSyncLockExpired(createdAt)).toBe(true);
  });

  it('keeps fresh locks active', () => {
    const createdAt = new Date(Date.now() - 60 * 1000);
    expect(isSyncLockExpired(createdAt)).toBe(false);
  });
});

describe('sync cancellation helpers', () => {
  beforeEach(() => {
    mocks.findFirst.mockReset();
    mocks.updateMany.mockReset();
    mocks.findUnique.mockReset();
    mocks.update.mockReset();
    mocks.findMany.mockReset();
  });

  it('requestSyncCancellation only touches a running sync log', async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });
    const result = await requestSyncCancellation(42);
    expect(result).toBe(true);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 42, status: 'running' },
      data: { cancelRequested: true },
    });
  });

  it('requestSyncCancellation reports false when no running log exists', async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    const result = await requestSyncCancellation(42);
    expect(result).toBe(false);
  });

  it('isSyncCancellationRequested reflects the stored flag', async () => {
    mocks.findUnique.mockResolvedValue({ cancelRequested: true });
    expect(await isSyncCancellationRequested(42)).toBe(true);

    mocks.findUnique.mockResolvedValue({ cancelRequested: false });
    expect(await isSyncCancellationRequested(42)).toBe(false);

    mocks.findUnique.mockResolvedValue(null);
    expect(await isSyncCancellationRequested(42)).toBe(false);
  });
});

describe('sync heartbeat', () => {
  beforeEach(() => {
    mocks.update.mockReset();
    mocks.findMany.mockReset();
  });

  it('touchSyncHeartbeat stamps the current time on the sync log', async () => {
    mocks.update.mockResolvedValue({});
    await touchSyncHeartbeat(7);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { lastHeartbeatAt: expect.any(Date) },
    });
  });

  it('markStaleSyncsStopped finalizes orphaned running syncs', async () => {
    const now = Date.now();
    mocks.findMany.mockResolvedValue([
      { id: 1, cancelRequested: true },
      { id: 2, cancelRequested: false },
    ]);
    const count = await markStaleSyncsStopped(now);
    expect(count).toBe(2);
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: {
        status: 'running',
        OR: [
          { lastHeartbeatAt: null, startedAt: { lt: expect.any(Date) } },
          { lastHeartbeatAt: { lt: expect.any(Date) } },
        ],
      },
      select: { id: true, cancelRequested: true },
    });
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { status: 'cancelled', endedAt: expect.any(Date) },
    });
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { status: 'failed', endedAt: expect.any(Date) },
    });
  });

  it('markStaleSyncsStopped leaves a fresh running sync untouched', async () => {
    mocks.findMany.mockResolvedValue([]);
    const count = await markStaleSyncsStopped(Date.now());
    expect(count).toBe(0);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe('acquireSyncLock single-global lock', () => {
  beforeEach(() => {
    mocks.findFirst.mockReset();
    mocks.update.mockReset();
    mocks.findMany.mockReset();
    mocks.create.mockReset();
    mocks.create.mockResolvedValue({ id: 99 });
    mocks.update.mockResolvedValue({});
  });

  // acquireSyncLock first runs markStaleSyncsStopped (findMany #1), then
  // scans all running rows (findMany #2).
  function stubRunning(staleRows: unknown[], runningRows: unknown[]) {
    mocks.findMany.mockResolvedValueOnce(staleRows).mockResolvedValueOnce(runningRows);
  }

  it('returns null and creates nothing when a fresh other-entity sync is running', async () => {
    stubRunning([], [
      { id: 1, entity: 'tv', startedAt: new Date(Date.now() - 60_000) },
    ]);
    const result = await acquireSyncLock('movie');
    expect(result).toBeNull();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1 } }),
    );
  });

  it('returns null when a fresh same-entity sync is running', async () => {
    stubRunning([], [
      { id: 2, entity: 'movie', startedAt: new Date(Date.now() - 60_000) },
    ]);
    const result = await acquireSyncLock('movie');
    expect(result).toBeNull();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('marks expired running syncs failed then creates a new lock', async () => {
    stubRunning([], [
      { id: 3, entity: 'tv', startedAt: new Date(Date.now() - 31 * 60_000) },
    ]);
    const result = await acquireSyncLock('movie');
    expect(result).toEqual({ id: 99 });
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 3 },
        data: { status: 'failed', endedAt: expect.any(Date) },
      }),
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { entity: 'movie', status: 'running' },
      }),
    );
  });

  it('creates a normalized running lock when no sync is running', async () => {
    stubRunning([], []);
    const result = await acquireSyncLock('movies');
    expect(result).toEqual({ id: 99 });
    expect(mocks.create).toHaveBeenCalledWith({
      data: { entity: 'movie', status: 'running' },
      select: { id: true },
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('returns null without failing an expired row when a fresh sync is also running', async () => {
    const now = Date.now();
    // Stale scan (findMany #1) returns []: both rows have recent heartbeats,
    // so markStaleSyncsStopped (heartbeat cutoff) finalizes neither - not
    // even the row whose startedAt is beyond the 30-minute lock expiry.
    stubRunning([], [
      {
        id: 10,
        entity: 'tv',
        startedAt: new Date(now - 60_000),
        lastHeartbeatAt: new Date(now),
      },
      {
        id: 11,
        entity: 'person',
        startedAt: new Date(now - 31 * 60_000),
        lastHeartbeatAt: new Date(now),
      },
    ]);

    const result = await acquireSyncLock('movie');

    expect(result).toBeNull();
    expect(mocks.create).not.toHaveBeenCalled();
    // The expired row must not be marked failed while a fresh row blocks.
    expect(mocks.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 11 } }),
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
