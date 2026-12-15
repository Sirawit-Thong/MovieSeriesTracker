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
    loginLog: {
      findMany: mocks.findMany,
      count: mocks.count,
    },
  },
}));

describe('GET /api/admin/login-logs CSV', () => {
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

  it("prefixes formula-leading cells with a single quote in CSV exports", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: 'log-1',
        userId: 'user-1',
        email: '=SUM(A1)',
        name: 'Normal Name',
        method: 'credentials',
        ip: '127.0.0.1',
        success: false,
        reason: '  @bad',
        createdAt: new Date('2026-01-02T03:04:05.000Z'),
      },
    ]);

    const response = await GET(new Request('http://localhost/api/admin/login-logs?format=csv'));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("'  @bad");
  });
});
