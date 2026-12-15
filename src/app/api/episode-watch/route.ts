import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { prisma } from '@/lib/db';

function isMissingTableError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2021'
  );
}

export async function GET(request: Request) {
  let session;
  try {
    session = await auth();
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const tvSeriesId = Number(searchParams.get('tvSeriesId'));
  if (!Number.isInteger(tvSeriesId) || tvSeriesId <= 0) {
    return NextResponse.json(
      { error: 'tvSeriesId is required and must be a positive integer' },
      { status: 400 },
    );
  }

  try {
    const items = await prisma.episodeWatch.findMany({
      where: { userId: session.user.id, tvSeriesId },
      select: { seasonNumber: true, episodeNumber: true, watchedAt: true },
      orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }],
    });
    return NextResponse.json({ items });
  } catch (error) {
    // P2021 (table not applied yet): the feature stays dormant instead of
    // breaking the TV detail page that also reads this data server-side.
    if (isMissingTableError(error)) {
      return NextResponse.json({ items: [] });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
