import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { parsePageParam } from '@/lib/admin-params';
import prisma from '@/lib/db';

const PAGE_SIZE = 20;

// Mirrors the sync-logs date handling: a bare YYYY-MM-DD end date means
// "through that whole day" via an exclusive next-midnight bound.
function parseDateRange(
  dateFrom: string | null,
  dateTo: string | null,
): { gte?: Date; lt?: Date; lte?: Date } | null {
  const range: { gte?: Date; lt?: Date; lte?: Date } = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    if (Number.isNaN(from.getTime())) return null;
    range.gte = from;
  }
  if (dateTo) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      const endExclusive = new Date(`${dateTo}T00:00:00.000Z`);
      if (Number.isNaN(endExclusive.getTime())) return null;
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
      range.lt = endExclusive;
    } else {
      const to = new Date(dateTo);
      if (Number.isNaN(to.getTime())) return null;
      range.lte = to;
    }
  }
  return range;
}

function isMissingTableError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2021'
  );
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const page = parsePageParam(searchParams.get('page'));
  if (page === null) {
    return NextResponse.json({ error: 'Invalid page parameter' }, { status: 400 });
  }
  const dateRange = parseDateRange(searchParams.get('dateFrom'), searchParams.get('dateTo'));
  if (dateRange === null) {
    return NextResponse.json({ error: 'Invalid date parameter' }, { status: 400 });
  }

  const where: Record<string, unknown> = {};
  const actorId = searchParams.get('actorId');
  if (actorId) where.actorId = actorId;
  const action = searchParams.get('action');
  if (action) where.action = action;
  if (dateRange.gte || dateRange.lt || dateRange.lte) {
    where.createdAt = dateRange;
  }

  const skip = (page - 1) * PAGE_SIZE;

  try {
    const [logs, total] = await Promise.all([
      prisma.adminAuditLog.findMany({
        where,
        select: {
          id: true,
          actorId: true,
          action: true,
          targetType: true,
          targetId: true,
          metadata: true,
          createdAt: true,
          actor: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: PAGE_SIZE,
      }),
      prisma.adminAuditLog.count({ where }),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      pageSize: PAGE_SIZE,
      totalPages: Math.ceil(total / PAGE_SIZE),
    });
  } catch (error) {
    // P2021 (table not applied yet): render the honest empty shape.
    if (isMissingTableError(error)) {
      return NextResponse.json({
        logs: [],
        total: 0,
        page,
        pageSize: PAGE_SIZE,
        totalPages: 0,
      });
    }
    console.error('[admin:audit-logs]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
