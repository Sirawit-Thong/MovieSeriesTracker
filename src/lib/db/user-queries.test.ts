import { describe, it, expect, vi, beforeEach } from 'vitest';
import { upsertAnnotation } from './user-queries';

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
}));

vi.mock('../db', () => {
  const prisma = {
    userAnnotation: {
      upsert: mocks.upsert,
    },
  };
  return { default: prisma, prisma };
});

describe('upsertAnnotation watchStatus default on create', () => {
  beforeEach(() => {
    mocks.upsert.mockReset();
    mocks.upsert.mockResolvedValue({ id: 1 });
  });

  it('defaults watchStatus to WANT_TO_WATCH on create when absent, leaving update untouched', async () => {
    await upsertAnnotation('user-1', 'MOVIE', 42, { notes: 'hi' });
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
    const arg = mocks.upsert.mock.calls[0][0];
    expect(arg.create).toEqual(
      expect.objectContaining({
        userId: 'user-1',
        entityType: 'MOVIE',
        entityId: 42,
        notes: 'hi',
        watchStatus: 'WANT_TO_WATCH',
      }),
    );
    expect(arg.update).not.toHaveProperty('watchStatus');
    expect(arg.update).toEqual({ notes: 'hi' });
  });

  it('passes an explicit watchStatus through to both create and update', async () => {
    await upsertAnnotation('user-1', 'MOVIE', 42, { watchStatus: 'WATCHED' });
    const arg = mocks.upsert.mock.calls[0][0];
    expect(arg.create.watchStatus).toBe('WATCHED');
    expect(arg.update.watchStatus).toBe('WATCHED');
  });

  it('preserves an explicit null watchStatus on both create and update', async () => {
    await upsertAnnotation('user-1', 'MOVIE', 42, { watchStatus: null });
    const arg = mocks.upsert.mock.calls[0][0];
    expect(arg.create).toHaveProperty('watchStatus', null);
    expect(arg.update).toHaveProperty('watchStatus', null);
  });
});
