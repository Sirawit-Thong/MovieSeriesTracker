import {NextResponse} from 'next/server';
import {requireAdmin} from '@/lib/admin';
import {parsePageParam} from '@/lib/admin-params';
import prisma from '@/lib/db';

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = value instanceof Date ? value.toISOString() : String(value);
  // Spreadsheet formula guard: a leading =, +, -, @ (after optional spaces)
  // or a leading tab/CR would execute as a formula when opened in Excel.
  const guarded = /^[\t\r]/.test(text) || /^[ \t]*[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const {searchParams} = new URL(request.url);
    const page = parsePageParam(searchParams.get('page'));
    if (page === null) {
      return NextResponse.json({error: 'Invalid page parameter'}, {status: 400});
    }
    const pageSize = 20;
    const skip = (page - 1) * pageSize;
    const search = searchParams.get('search') ?? '';
    const method = searchParams.get('method') ?? '';
    const success = searchParams.get('success');

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        {email: {contains: search, mode: 'insensitive'}},
        {name: {contains: search, mode: 'insensitive'}},
      ];
    }
    if (method) {
      where.method = method;
    }
    if (success !== null && success !== '') {
      where.success = success === 'true';
    }

    if (searchParams.get('format') === 'csv') {
      const csvLogs = await prisma.loginLog.findMany({
        where,
        select: {
          id: true,
          userId: true,
          email: true,
          name: true,
          method: true,
          ip: true,
          success: true,
          reason: true,
          createdAt: true,
        },
        orderBy: {createdAt: 'desc'},
      });
      const header = 'id,userId,email,name,method,ip,success,reason,createdAt';
      const lines = csvLogs.map((log) =>
        [
          log.id,
          log.userId,
          log.email,
          log.name,
          log.method,
          log.ip,
          log.success,
          log.reason,
          log.createdAt,
        ]
          .map(csvEscape)
          .join(','),
      );
      const filename = `login-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      return new NextResponse([header, ...lines].join('\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }

    const [logs, total] = await Promise.all([
      prisma.loginLog.findMany({
        where,
        select: {
          id: true,
          userId: true,
          email: true,
          name: true,
          method: true,
          ip: true,
          success: true,
          reason: true,
          createdAt: true,
        },
        orderBy: {createdAt: 'desc'},
        skip,
        take: pageSize,
      }),
      prisma.loginLog.count({where}),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (error) {
    console.error('[admin:login-logs]', error);
    return NextResponse.json({error: 'Internal server error'}, {status: 500});
  }
}
