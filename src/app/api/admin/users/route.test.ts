import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
}));

vi.mock('@/lib/admin', () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock('@/lib/db', () => ({
  default: {
    user: {
      findMany: mocks.findMany,
      count: mocks.count,
    },
  },
}));

describe('GET /api/admin/users banned filter', () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset();
    mocks.findMany.mockReset();
    mocks.count.mockReset();
    mocks.requireAdmin.mockResolvedValue({
      user: { id: 'admin-1', role: 'ADMIN' },
    });
    mocks.findMany.mockResolvedValue([]);
    mocks.count.mockResolvedValue(0);
  });

  it('adds banned to the where clause when ?banned=true is present', async () => {
    const response = await GET(new Request('http://localhost/api/admin/users?banned=true'));

    expect(response.status).toBe(200);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ banned: true }),
      }),
    );
    expect(mocks.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ banned: true }),
    });
  });
});
