import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { POST } from './toggle/route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  prisma: {
    $transaction: vi.fn(),
    episodeWatch: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn(), count: vi.fn() },
    tvSeries: { findUnique: vi.fn() },
    userAnnotation: { findUnique: vi.fn(), upsert: vi.fn() },
  },
}));

vi.mock('@/lib/auth/config', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/db', () => ({
  prisma: mocks.prisma,
}));

// The toggle route writes through prisma.$transaction; the tx client in
// tests reuses the same mock fns, so tx call args are the observable
// saved values under test.
function makeAnnotationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    userId: 'user-1',
    entityType: 'TV',
    entityId: 42,
    watchStatus: 'WATCHING',
    personalRating: null,
    currentEpisode: 1,
    totalEpisodes: 10,
    notes: null,
    watchDate: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const UNIQUE_WHERE = {
  userId_entityType_entityId: { userId: 'user-1', entityType: 'TV', entityId: 42 },
};

function getRequest(query = '?tvSeriesId=42') {
  return new Request(`http://localhost/api/episode-watch${query}`);
}

function toggleRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/episode-watch/toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('GET /api/episode-watch', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.prisma.episodeWatch.findMany.mockReset();
    mocks.auth.mockResolvedValue({ user: { id: 'user-1' } });
    mocks.prisma.episodeWatch.findMany.mockResolvedValue([]);
  });

  it('returns watched rows for the user and series', async () => {
    mocks.prisma.episodeWatch.findMany.mockResolvedValue([
      { seasonNumber: 1, episodeNumber: 2, watchedAt: '2026-01-02T00:00:00.000Z' },
    ]);

    const response = await GET(getRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      items: [{ seasonNumber: 1, episodeNumber: 2, watchedAt: '2026-01-02T00:00:00.000Z' }],
    });
    expect(mocks.prisma.episodeWatch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', tvSeriesId: 42 } }),
    );
  });

  it('returns 401 without a session and never queries', async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await GET(getRequest());

    expect(response.status).toBe(401);
    expect(mocks.prisma.episodeWatch.findMany).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid tvSeriesId before any query', async () => {
    for (const query of [
      '',
      '?tvSeriesId=0',
      '?tvSeriesId=-1',
      '?tvSeriesId=abc',
      '?tvSeriesId=1.5',
    ]) {
      mocks.prisma.episodeWatch.findMany.mockClear();
      const response = await GET(getRequest(query));
      expect(response.status, query).toBe(400);
      expect(mocks.prisma.episodeWatch.findMany).not.toHaveBeenCalled();
    }
  });

  it('returns empty items on P2021 (table not applied yet)', async () => {
    mocks.prisma.episodeWatch.findMany.mockRejectedValue(
      Object.assign(new Error('The table does not exist'), { code: 'P2021' }),
    );

    const response = await GET(getRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ items: [] });
  });
});

describe('POST /api/episode-watch/toggle', () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.prisma.$transaction.mockReset();
    mocks.prisma.episodeWatch.upsert.mockReset();
    mocks.prisma.episodeWatch.deleteMany.mockReset();
    mocks.prisma.episodeWatch.count.mockReset();
    mocks.prisma.tvSeries.findUnique.mockReset();
    mocks.prisma.userAnnotation.findUnique.mockReset();
    mocks.prisma.userAnnotation.upsert.mockReset();

    mocks.auth.mockResolvedValue({ user: { id: 'user-1' } });
    mocks.prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mocks.prisma) => Promise<unknown>) =>
        cb({
          episodeWatch: mocks.prisma.episodeWatch,
          tvSeries: mocks.prisma.tvSeries,
          userAnnotation: mocks.prisma.userAnnotation,
        } as typeof mocks.prisma),
    );
    mocks.prisma.episodeWatch.upsert.mockResolvedValue({});
    mocks.prisma.episodeWatch.deleteMany.mockResolvedValue({ count: 1 });
    mocks.prisma.episodeWatch.count.mockResolvedValue(1);
    mocks.prisma.tvSeries.findUnique.mockResolvedValue({ numberOfEpisodes: 10 });
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'WANT_TO_WATCH' });
    mocks.prisma.userAnnotation.upsert.mockResolvedValue(makeAnnotationRow());
  });

  it('toggle on creates the row and syncs scalar currentEpisode with WATCHING', async () => {
    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: true }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      watched: true,
      watchedCount: 1,
      currentEpisode: 1,
      watchStatus: 'WATCHING',
      annotation: makeAnnotationRow(),
    });
    expect(mocks.prisma.episodeWatch.upsert).toHaveBeenCalledWith({
      where: {
        userId_tvSeriesId_seasonNumber_episodeNumber: {
          userId: 'user-1',
          tvSeriesId: 42,
          seasonNumber: 1,
          episodeNumber: 1,
        },
      },
      create: { userId: 'user-1', tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1 },
      update: {},
    });
    expect(mocks.prisma.userAnnotation.upsert).toHaveBeenCalledWith({
      where: UNIQUE_WHERE,
      create: {
        userId: 'user-1',
        entityType: 'TV',
        entityId: 42,
        watchStatus: 'WATCHING',
        currentEpisode: 1,
        totalEpisodes: 10,
      },
      update: { currentEpisode: 1, totalEpisodes: 10, watchStatus: 'WATCHING' },
    });
  });

  it('toggle on with no annotation creates one with explicit WATCHING status', async () => {
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue(null);

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: true }),
    );

    expect(response.status).toBe(200);
    expect(mocks.prisma.userAnnotation.upsert).toHaveBeenCalledWith({
      where: UNIQUE_WHERE,
      create: {
        userId: 'user-1',
        entityType: 'TV',
        entityId: 42,
        watchStatus: 'WATCHING',
        currentEpisode: 1,
        totalEpisodes: 10,
      },
      update: { currentEpisode: 1, totalEpisodes: 10, watchStatus: 'WATCHING' },
    });
  });

  it('toggle reaching the series total syncs WATCHED', async () => {
    mocks.prisma.episodeWatch.count.mockResolvedValue(10);
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'WATCHING' });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 2, episodeNumber: 5, watched: true }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.watchStatus).toBe('WATCHED');
    expect(body.currentEpisode).toBe(10);
    expect(mocks.prisma.userAnnotation.upsert).toHaveBeenCalledWith({
      where: UNIQUE_WHERE,
      create: {
        userId: 'user-1',
        entityType: 'TV',
        entityId: 42,
        watchStatus: 'WATCHED',
        currentEpisode: 10,
        totalEpisodes: 10,
      },
      update: { currentEpisode: 10, totalEpisodes: 10, watchStatus: 'WATCHED' },
    });
  });

  it('pins count above the series total as WATCHED with the raw count', async () => {
    mocks.prisma.episodeWatch.count.mockResolvedValue(11);
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'WATCHING' });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: true }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.watchStatus).toBe('WATCHED');
    expect(body.currentEpisode).toBe(11);
    expect(mocks.prisma.userAnnotation.upsert).toHaveBeenCalledWith({
      where: UNIQUE_WHERE,
      create: {
        userId: 'user-1',
        entityType: 'TV',
        entityId: 42,
        watchStatus: 'WATCHED',
        currentEpisode: 11,
        totalEpisodes: 10,
      },
      update: { currentEpisode: 11, totalEpisodes: 10, watchStatus: 'WATCHED' },
    });
  });

  it('toggle off below total moves WATCHED back to WATCHING and decrements', async () => {
    mocks.prisma.episodeWatch.count.mockResolvedValue(9);
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'WATCHED' });
    mocks.prisma.userAnnotation.upsert.mockResolvedValue(
      makeAnnotationRow({ watchStatus: 'WATCHING', currentEpisode: 9 }),
    );

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 2, episodeNumber: 5, watched: false }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      watched: false,
      watchedCount: 9,
      currentEpisode: 9,
      watchStatus: 'WATCHING',
      annotation: makeAnnotationRow({ watchStatus: 'WATCHING', currentEpisode: 9 }),
    });
    expect(mocks.prisma.episodeWatch.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', tvSeriesId: 42, seasonNumber: 2, episodeNumber: 5 },
    });
    expect(mocks.prisma.episodeWatch.upsert).not.toHaveBeenCalled();
    expect(mocks.prisma.userAnnotation.upsert).toHaveBeenCalledWith({
      where: UNIQUE_WHERE,
      create: {
        userId: 'user-1',
        entityType: 'TV',
        entityId: 42,
        watchStatus: 'WATCHING',
        currentEpisode: 9,
        totalEpisodes: 10,
      },
      update: { currentEpisode: 9, totalEpisodes: 10, watchStatus: 'WATCHING' },
    });
  });

  it('toggle off with no annotation is a 200 no-op without annotation writes', async () => {
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue(null);
    mocks.prisma.episodeWatch.count.mockResolvedValue(0);
    mocks.prisma.episodeWatch.deleteMany.mockResolvedValue({ count: 0 });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: false }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      watched: false,
      watchedCount: 0,
      currentEpisode: 0,
      watchStatus: null,
    });
    expect(mocks.prisma.userAnnotation.upsert).not.toHaveBeenCalled();
  });

  it('completing a DROPPED series overrides to WATCHED', async () => {
    mocks.prisma.episodeWatch.count.mockResolvedValue(10);
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'DROPPED' });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 2, episodeNumber: 5, watched: true }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.watchStatus).toBe('WATCHED');
    expect(mocks.prisma.userAnnotation.upsert.mock.calls[0][0].update).toEqual({
      currentEpisode: 10,
      totalEpisodes: 10,
      watchStatus: 'WATCHED',
    });
  });

  it('preserves DROPPED below total without writing watchStatus', async () => {
    mocks.prisma.episodeWatch.count.mockResolvedValue(2);
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'DROPPED' });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 2, watched: true }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.watchStatus).toBe('DROPPED');
    expect(mocks.prisma.userAnnotation.upsert.mock.calls[0][0].update).toEqual({
      currentEpisode: 2,
      totalEpisodes: 10,
    });
  });

  it('treats an explicit-null status row like WANT_TO_WATCH on partial watch', async () => {
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: null });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: true }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.watchStatus).toBe('WATCHING');
    expect(mocks.prisma.userAnnotation.upsert.mock.calls[0][0].update).toEqual({
      currentEpisode: 1,
      totalEpisodes: 10,
      watchStatus: 'WATCHING',
    });
  });

  it('moves WATCHED to WATCHING when the series total is unknown (null)', async () => {
    mocks.prisma.tvSeries.findUnique.mockResolvedValue({ numberOfEpisodes: null });
    mocks.prisma.episodeWatch.count.mockResolvedValue(0);
    mocks.prisma.userAnnotation.findUnique.mockResolvedValue({ watchStatus: 'WATCHED' });

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: false }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.watchStatus).toBe('WATCHING');
    expect(mocks.prisma.userAnnotation.upsert.mock.calls[0][0].update).toEqual({
      currentEpisode: 0,
      watchStatus: 'WATCHING',
    });
  });

  it('accepts season 0 (specials) toggles', async () => {
    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 0, episodeNumber: 1, watched: true }),
    );

    expect(response.status).toBe(200);
    expect(mocks.prisma.episodeWatch.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId: 'user-1', tvSeriesId: 42, seasonNumber: 0, episodeNumber: 1 },
      }),
    );
  });

  it('returns 400 for invalid toggle bodies before any writes', async () => {
    const badBodies = [
      { tvSeriesId: 0, seasonNumber: 1, episodeNumber: 1, watched: true },
      { tvSeriesId: 42, seasonNumber: -1, episodeNumber: 1, watched: true },
      { tvSeriesId: 42, seasonNumber: 1, episodeNumber: 0, watched: true },
      { tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: 'yes' },
      { tvSeriesId: 42, seasonNumber: 1.5, episodeNumber: 1, watched: true },
    ];
    for (const body of badBodies) {
      mocks.prisma.episodeWatch.upsert.mockClear();
      mocks.prisma.episodeWatch.deleteMany.mockClear();
      const response = await POST(toggleRequest(body));
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(mocks.prisma.episodeWatch.upsert).not.toHaveBeenCalled();
      expect(mocks.prisma.episodeWatch.deleteMany).not.toHaveBeenCalled();
    }
  });

  it('returns 401 without a session on toggle', async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: true }),
    );

    expect(response.status).toBe(401);
    expect(mocks.prisma.episodeWatch.upsert).not.toHaveBeenCalled();
  });

  it('returns generic 500 on P2021 from the transaction before any writes', async () => {
    mocks.prisma.$transaction.mockRejectedValue(
      Object.assign(new Error('The table does not exist'), { code: 'P2021' }),
    );

    const response = await POST(
      toggleRequest({ tvSeriesId: 42, seasonNumber: 1, episodeNumber: 1, watched: true }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Internal server error' });
    expect(mocks.prisma.userAnnotation.upsert).not.toHaveBeenCalled();
    expect(mocks.prisma.episodeWatch.upsert).not.toHaveBeenCalled();
  });
});
