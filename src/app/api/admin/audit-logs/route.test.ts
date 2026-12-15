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
    adminAuditLog: {
      findMany: mocks.findMany,
      count: mocks.count,
    },
  },
}));

function makeRequest(query = '') {
  return new Request(`http://localhost/api/admin/audit-logs${query}`);
}

describe('GET /api/admin/audit-logs', () => {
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

  it('filters by actorId, action, and inclusive date range', async () => {
    const response = await GET(
      makeRequest('?actorId=admin-1&action=user.ban&dateFrom=2026-01-01&dateTo=2026-01-31'),
    );

    expect(response.status).toBe(200);
    const where = mocks.findMany.mock.calls[0][0].where;
    expect(where.actorId).toBe('admin-1');
    expect(where.action).toBe('user.ban');
    expect(where.createdAt.gte).toEqual(new Date('2026-01-01'));
    // Bare dateTo is through that whole day: exclusive next-midnight bound.
    expect(where.createdAt.lt).toEqual(new Date('2026-02-01T00:00:00.000Z'));
    expect(mocks.count).toHaveBeenCalledWith({ where });
    await expect(response.json()).resolves.toMatchObject({
      logs: [],
      total: 0,
      page: 1,
      totalPages: 0,
    });
  });

  it('returns an empty paginated shape on P2021 (table not applied yet)', async () => {
    mocks.findMany.mockRejectedValue(
      Object.assign(new Error('The table does not exist'), { code: 'P2021' }),
    );

    const response = await GET(makeRequest('?page=2'));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      logs: [],
      total: 0,
      page: 2,
      pageSize: 20,
      totalPages: 0,
    });
  });

  it('returns 400 for an invalid date filter before querying', async () => {
    const response = await GET(makeRequest('?dateFrom=not-a-date'));

    expect(response.status).toBe(400);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});
