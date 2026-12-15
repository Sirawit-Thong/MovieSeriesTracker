import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { parsePageParam } from '@/lib/admin-params';
import prisma from '@/lib/db';

const VALID_STATUSES = ['running', 'completed', 'failed', 'cancelled'];
const ENTITY_ALIASES: Record<string, string> = {
  movies: 'movie',
  persons: 'person',
};
const VALID_ENTITIES = ['all', 'movie', 'tv', 'person', 'movies', 'persons'];

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = value instanceof Date ? value.toISOString() : String(value);
  // Spreadsheet formula guard: a leading =, +, -, @ (after optional spaces)
  // or a leading tab/CR would execute as a formula when opened in Excel.
  const guarded = /^[\t\r]/.test(text) || /^[ \t]*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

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
    // A bare YYYY-MM-DD end date means "through that whole day": use an
    // exclusive next-midnight bound instead of that day's midnight.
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

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const page = parsePageParam(searchParams.get('page'));
    if (page === null) {
      return NextResponse.json({ error: 'Invalid page parameter' }, { status: 400 });
    }
    const pageSize = 20;
    const skip = (page - 1) * pageSize;

    const status = searchParams.get('status') ?? '';
    if (status && !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Invalid status parameter' }, { status: 400 });
    }
    const rawEntity = searchParams.get('entity') ?? '';
    if (rawEntity && !VALID_ENTITIES.includes(rawEntity)) {
      return NextResponse.json({ error: 'Invalid entity parameter' }, { status: 400 });
    }
    const dateRange = parseDateRange(searchParams.get('dateFrom'), searchParams.get('dateTo'));
    if (dateRange === null) {
      return NextResponse.json({ error: 'Invalid date parameter' }, { status: 400 });
    }

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (rawEntity) where.entity = ENTITY_ALIASES[rawEntity] ?? rawEntity;
    if (dateRange.gte || dateRange.lt || dateRange.lte) {
      where.startedAt = dateRange;
    }

    if (searchParams.get('format') === 'csv') {
      const logs = await prisma.syncLog.findMany({
        where,
        orderBy: { startedAt: 'desc' },
      });
      const header = 'id,entity,status,processed,errors,duration,startedAt,endedAt,details';
      const lines = logs.map((log) =>
        [
          log.id,
          log.entity,
          log.status,
          log.processed,
          log.errors,
          log.duration,
          log.startedAt,
          log.endedAt,
          log.details,
        ]
          .map(csvEscape)
          .join(','),
      );
      const filename = `sync-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      return new NextResponse([header, ...lines].join('\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    const [logs, total] = await Promise.all([
      prisma.syncLog.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.syncLog.count({ where }),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (error) {
    console.error('[admin:sync-logs]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
