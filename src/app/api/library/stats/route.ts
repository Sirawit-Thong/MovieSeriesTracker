import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { prisma } from '@/lib/db';

// Stats cover user annotations only: custom-watchlist-only synthetic items
// are excluded, so totals describe annotated library entries.
export async function GET(_request: Request) {
  let session;
  try {
    session = await auth();
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const annotations = await prisma.userAnnotation.findMany({
    where: { userId: session.user.id },
    select: {
      entityType: true,
      entityId: true,
      watchStatus: true,
      personalRating: true,
      currentEpisode: true,
      createdAt: true,
    },
  });

  const byStatus = { WATCHED: 0, WATCHING: 0, WANT_TO_WATCH: 0, DROPPED: 0 };
  const byType = { MOVIE: 0, TV: 0 };
  let ratingSum = 0;
  let ratingCount = 0;
  let episodesWatched = 0;

  for (const a of annotations) {
    if (a.watchStatus && a.watchStatus in byStatus) {
      byStatus[a.watchStatus as keyof typeof byStatus] += 1;
    }
    if (a.entityType === 'MOVIE') byType.MOVIE += 1;
    else if (a.entityType === 'TV') byType.TV += 1;
    if (a.personalRating != null) {
      ratingSum += a.personalRating;
      ratingCount += 1;
    }
    if (a.entityType === 'TV') episodesWatched += a.currentEpisode ?? 0;
  }

  const movieIds = [
    ...new Set(annotations.filter((a) => a.entityType === 'MOVIE').map((a) => a.entityId)),
  ];
  const tvIds = [
    ...new Set(annotations.filter((a) => a.entityType === 'TV').map((a) => a.entityId)),
  ];

  const [movies, tvSeries] = await Promise.all([
    movieIds.length > 0
      ? prisma.movie.findMany({
          where: { id: { in: movieIds } },
          select: {
            id: true,
            releaseDate: true,
            genres: {
              select: {
                genreId: true,
                genre: { select: { id: true, name: true } },
              },
            },
          },
        })
      : [],
    tvIds.length > 0
      ? prisma.tvSeries.findMany({
          where: { id: { in: tvIds } },
          select: {
            id: true,
            firstAirDate: true,
            genres: {
              select: {
                genreId: true,
                genre: { select: { id: true, name: true } },
              },
            },
          },
        })
      : [],
  ]);

  const genreMap = new Map<number, { id: number; name: string; count: number }>();
  const yearSet = new Set<number>();

  for (const movie of movies) {
    if (movie.releaseDate) {
      const date = movie.releaseDate;
      const value = date instanceof Date ? date.getUTCFullYear() : Number(String(date).slice(0, 4));
      if (Number.isInteger(value)) yearSet.add(value);
    }
    for (const g of movie.genres) {
      const genre = g.genre;
      if (!genre) continue;
      const existing = genreMap.get(genre.id);
      if (existing) existing.count += 1;
      else genreMap.set(genre.id, { id: genre.id, name: genre.name, count: 1 });
    }
  }

  for (const tv of tvSeries) {
    if (tv.firstAirDate) {
      const value = Number(String(tv.firstAirDate).slice(0, 4));
      if (Number.isInteger(value)) yearSet.add(value);
    }
    for (const g of tv.genres) {
      const genre = g.genre;
      if (!genre) continue;
      const existing = genreMap.get(genre.id);
      if (existing) existing.count += 1;
      else genreMap.set(genre.id, { id: genre.id, name: genre.name, count: 1 });
    }
  }

  const genres = [...genreMap.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );

  return NextResponse.json({
    total: annotations.length,
    byStatus,
    byType,
    meanPersonalRating: ratingCount > 0 ? ratingSum / ratingCount : null,
    episodesWatched,
    genres,
    years: [...yearSet].sort((a, b) => b - a),
  });
}
