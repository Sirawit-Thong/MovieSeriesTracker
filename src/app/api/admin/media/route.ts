import {NextResponse} from 'next/server';
import {requireAdmin} from '@/lib/admin';
import {parsePageParam} from '@/lib/admin-params';
import prisma from '@/lib/db';
import {logAdminAction} from '@/lib/admin-audit';

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const {searchParams} = new URL(request.url);
    const rawType = searchParams.get('type') ?? 'movies';
    const typeMap: Record<string, string> = {movie: 'movies', tv: 'tv', person: 'persons'};
    const type = typeMap[rawType] ?? rawType;
    const search = searchParams.get('q');
    const page = parsePageParam(searchParams.get('page'));
    if (page === null) {
      return NextResponse.json({error: 'Invalid page parameter'}, {status: 400});
    }
    const pageSize = 20;
    const skip = (page - 1) * pageSize;

    if (!['movies', 'tv', 'persons'].includes(type)) {
      return NextResponse.json({error: 'Invalid type'}, {status: 400});
    }

    const staleDaysParam = searchParams.get('staleDays');
    let staleCutoff: Date | null = null;
    if (staleDaysParam !== null && staleDaysParam !== '') {
      const staleDays = Number(staleDaysParam);
      if (!Number.isInteger(staleDays) || staleDays < 0) {
        return NextResponse.json({error: 'Invalid staleDays parameter'}, {status: 400});
      }
      staleCutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);
    }

    const sortBy = searchParams.get('sortBy');
    const orderBy =
      sortBy === 'lastFetchedAt'
        ? {lastFetchedAt: {sort: 'asc', nulls: 'first'} as const}
        : {tmdbId: 'desc' as const};

    const conditions: Record<string, unknown>[] = [];
    if (search) {
      if (type === 'movies') {
        conditions.push({
          OR: [
            {title: {contains: search, mode: 'insensitive'}},
            {originalTitle: {contains: search, mode: 'insensitive'}},
          ],
        });
      } else if (type === 'tv') {
        conditions.push({
          OR: [
            {name: {contains: search, mode: 'insensitive'}},
            {originalName: {contains: search, mode: 'insensitive'}},
          ],
        });
      } else {
        conditions.push({
          OR: [{name: {contains: search, mode: 'insensitive'}}],
        });
      }
    }
    if (staleCutoff) {
      // Null lastFetchedAt counts as stale (never fetched), matching the
      // dashboard's stale-content counts in admin/page.tsx.
      conditions.push({
        OR: [{lastFetchedAt: null}, {lastFetchedAt: {lt: staleCutoff}}],
      });
    }

    const where: Record<string, unknown> = {};
    if (conditions.length > 0) {
      where.AND = conditions;
    }

    let items: unknown[];
    let total: number;

    if (type === 'movies') {
      const [movies, count] = await Promise.all([
        prisma.movie.findMany({
          where,
          select: {
            id: true, tmdbId: true, title: true, originalTitle: true,
            releaseDate: true, voteAverage: true, posterPath: true,
            lastFetchedAt: true,
          },
          orderBy,
          skip, take: pageSize,
        }),
        prisma.movie.count({where}),
      ]);
      items = movies;
      total = count;
    } else if (type === 'tv') {
      const [series, count] = await Promise.all([
        prisma.tvSeries.findMany({
          where,
          select: {
            id: true, tmdbId: true, name: true, originalName: true,
            firstAirDate: true, voteAverage: true, posterPath: true,
            lastFetchedAt: true,
          },
          orderBy,
          skip, take: pageSize,
        }),
        prisma.tvSeries.count({where}),
      ]);
      items = series;
      total = count;
    } else {
      const [persons, count] = await Promise.all([
        prisma.person.findMany({
          where,
          select: {
            id: true, tmdbId: true, name: true, profilePath: true,
            knownForDepartment: true, lastFetchedAt: true,
          },
          orderBy,
          skip, take: pageSize,
        }),
        prisma.person.count({where}),
      ]);
      items = persons;
      total = count;
    }

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (error) {
    console.error('[admin:media]', error);
    return NextResponse.json({error: 'Internal server error'}, {status: 500});
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const {searchParams} = new URL(request.url);
    const type = searchParams.get('type');
    const rawId = searchParams.get('id');
    if (!['movies', 'tv', 'persons'].includes(type ?? '')) {
      return NextResponse.json({error: 'Invalid type'}, {status: 400});
    }
    if (!rawId || !Number.isInteger(Number(rawId))) {
      return NextResponse.json({error: 'id is required and must be an integer'}, {status: 400});
    }
    const id = Number(rawId);

    let snapshot: {tmdbId: number; title: string | null} | null = null;
    if (type === 'movies') {
      const existing = await prisma.movie.findUnique({where: {id}, select: {id: true, tmdbId: true, title: true}});
      if (!existing) {
        return NextResponse.json({error: 'Media not found'}, {status: 404});
      }
      snapshot = {tmdbId: existing.tmdbId, title: existing.title};
      await prisma.movie.delete({where: {id}});
    } else if (type === 'tv') {
      const existing = await prisma.tvSeries.findUnique({where: {id}, select: {id: true, tmdbId: true, name: true}});
      if (!existing) {
        return NextResponse.json({error: 'Media not found'}, {status: 404});
      }
      snapshot = {tmdbId: existing.tmdbId, title: existing.name};
      await prisma.tvSeries.delete({where: {id}});
    } else {
      const existing = await prisma.person.findUnique({where: {id}, select: {id: true, tmdbId: true, name: true}});
      if (!existing) {
        return NextResponse.json({error: 'Media not found'}, {status: 404});
      }
      snapshot = {tmdbId: existing.tmdbId, title: existing.name};
      await prisma.person.delete({where: {id}});
    }

    await logAdminAction({
      actorId: auth.user.id,
      action: 'media.delete',
      targetType: type === 'movies' ? 'movie' : type === 'tv' ? 'tv' : 'person',
      targetId: String(id),
      metadata: {type, tmdbId: snapshot?.tmdbId ?? null, title: snapshot?.title ?? null},
    });

    return NextResponse.json({success: true});
  } catch (error) {
    console.error('[admin:media:delete]', error);
    return NextResponse.json({error: 'Internal server error'}, {status: 500});
  }
}
