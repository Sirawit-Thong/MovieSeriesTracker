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
    syncLog: {
      findMany: mocks.findMany,
      count: mocks.count,
    },
  },
}));

describe('GET /api/admin/sync-logs', () => {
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

  it('applies status, entity and date-range filters to findMany and count', async () => {
    const response = await GET(
      new Request(
        'http://localhost/api/admin/sync-logs?status=failed&entity=movie&dateFrom=2026-01-01&dateTo=2026-01-31',
      ),
    );

    expect(response.status).toBe(200);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'failed',
          entity: 'movie',
          startedAt: {
            gte: expect.any(Date),
            lt: expect.any(Date),
          },
        }),
      }),
    );
    expect(mocks.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'failed', entity: 'movie' }),
      }),
    );
  });

  it('returns CSV with quoted escaping when ?format=csv', async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: 7,
        entity: 'movie',
        status: 'failed',
        processed: 3,
        errors: 1,
        duration: 1200,
        startedAt: new Date('2026-01-02T03:04:05.000Z'),
        endedAt: new Date('2026-01-02T03:04:06.200Z'),
        details: 'boom, "bad" thing',
      },
    ]);

    const response = await GET(
      new Request('http://localhost/api/admin/sync-logs?format=csv&status=failed'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(response.headers.get('content-disposition')).toContain(
      'attachment; filename="sync-logs-',
    );
    const csv = await response.text();
    expect(csv.split('\n')[0]).toBe(
      'id,entity,status,processed,errors,duration,startedAt,endedAt,details',
    );
    expect(csv).toContain('"boom, ""bad"" thing"');
  });

  it("prefixes formula-leading cells with a single quote in CSV exports", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: 8,
        entity: '=SUM(A1)',
        status: 'failed',
        processed: 0,
        errors: 1,
        duration: null,
        startedAt: new Date('2026-01-02T03:04:05.000Z'),
        endedAt: null,
        details: '  =2+5',
      },
    ]);

    const response = await GET(new Request('http://localhost/api/admin/sync-logs?format=csv'));
    const csv = await response.text();

    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("'  =2+5");
  });
});
