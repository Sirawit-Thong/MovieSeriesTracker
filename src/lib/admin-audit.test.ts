import { describe, it, expect, vi, beforeEach } from 'vitest';
import { logAdminAction } from './admin-audit';
import { Prisma } from '../../generated/prisma/client';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  default: {
    adminAuditLog: { create: mocks.create },
  },
}));

vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: mocks.loggerError }),
}));

describe('logAdminAction', () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.loggerError.mockReset();
    mocks.create.mockResolvedValue({ id: 1 });
  });

  it('creates an audit row with null defaults for omitted fields', async () => {
    await logAdminAction({ actorId: 'admin-1', action: 'sync.stop' });

    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin-1',
        action: 'sync.stop',
        targetType: null,
        targetId: null,
        metadata: Prisma.DbNull,
      },
    });
  });

  it('passes target and metadata through', async () => {
    await logAdminAction({
      actorId: 'admin-1',
      action: 'user.role_update',
      targetType: 'user',
      targetId: 'user-9',
      metadata: { from: 'USER', to: 'ADMIN' },
    });

    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin-1',
        action: 'user.role_update',
        targetType: 'user',
        targetId: 'user-9',
        metadata: { from: 'USER', to: 'ADMIN' },
      },
    });
    expect(mocks.loggerError).not.toHaveBeenCalled();
  });

  it('swallows create failures and logs instead of throwing', async () => {
    mocks.create.mockRejectedValue(new Error('table missing'));

    await expect(
      logAdminAction({ actorId: 'admin-1', action: 'user.delete' }),
    ).resolves.toBeUndefined();
    expect(mocks.loggerError).toHaveBeenCalledTimes(1);
  });
});
