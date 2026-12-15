import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { prisma } from '@/lib/db';
import type { WatchStatus } from '../../../../../generated/prisma/client';

/**
 * Toggle one episode's watched row, then derive the scalar annotation:
 * currentEpisode is the total watched count across all seasons.
 * Status derivation (inside the transaction, from the current annotation):
 * count >= total (> 0) -> WATCHED (overrides even DROPPED); below total,
 * WATCHED -> WATCHING, WANT_TO_WATCH or an explicit-null status with any
 * watched episode -> WATCHING, DROPPED and other statuses preserved;
 * count == 0 keeps the existing status except WATCHED -> WATCHING.
 * The episode write and the annotation sync run in one transaction, so a
 * mid-failure rolls both back and the detail UI's revert stays truthful.
 * All failures (including P2021 before the table is applied) collapse to
 * the generic 500 shape; the detail UI maps any failure to its honest
 * error state. On success the response carries the full updated
 * `annotation` row (omitted when no annotation write occurred) so the
 * client can sync its annotation context without a refetch.
 */
export async function POST(request: Request) {
  let session;
  try {
    session = await auth();
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { tvSeriesId, seasonNumber, episodeNumber, watched } = body;
  if (
    typeof tvSeriesId !== 'number' ||
    !Number.isInteger(tvSeriesId) ||
    tvSeriesId <= 0 ||
    typeof seasonNumber !== 'number' ||
    !Number.isInteger(seasonNumber) ||
    seasonNumber < 0 ||
    typeof episodeNumber !== 'number' ||
    !Number.isInteger(episodeNumber) ||
    episodeNumber < 1 ||
    typeof watched !== 'boolean'
  ) {
    return NextResponse.json(
      {
        error:
          'tvSeriesId must be a positive integer, seasonNumber an integer >= 0, episodeNumber an integer >= 1, and watched a boolean',
      },
      { status: 400 },
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (watched) {
        await tx.episodeWatch.upsert({
          where: {
            userId_tvSeriesId_seasonNumber_episodeNumber: {
              userId,
              tvSeriesId,
              seasonNumber,
              episodeNumber,
            },
          },
          create: { userId, tvSeriesId, seasonNumber, episodeNumber },
          update: {},
        });
      } else {
        // deleteMany keeps unwatch idempotent when the row is already absent.
        await tx.episodeWatch.deleteMany({
          where: { userId, tvSeriesId, seasonNumber, episodeNumber },
        });
      }

      const watchedCount = await tx.episodeWatch.count({
        where: { userId, tvSeriesId },
      });
      const series = await tx.tvSeries.findUnique({
        where: { id: tvSeriesId },
        select: { numberOfEpisodes: true },
      });
      const totalEpisodes = series?.numberOfEpisodes ?? 0;

      const annotation = await tx.userAnnotation.findUnique({
        where: {
          userId_entityType_entityId: { userId, entityType: 'TV', entityId: tvSeriesId },
        },
        select: { watchStatus: true },
      });
      const currentStatus: WatchStatus | null = annotation?.watchStatus ?? null;

      let derived: WatchStatus | null;
      let keepStatus = false;
      if (totalEpisodes > 0 && watchedCount >= totalEpisodes) {
        derived = 'WATCHED';
      } else if (
        watchedCount > 0 &&
        (currentStatus === null || currentStatus === 'WANT_TO_WATCH')
      ) {
        derived = 'WATCHING';
      } else if (currentStatus === 'WATCHED') {
        derived = 'WATCHING';
      } else {
        derived = currentStatus;
        keepStatus = true;
      }

      // No annotation + unwatch: nothing to sync. Otherwise the scalar
      // currentEpisode always mirrors the watched-row count. Create always
      // carries an explicit status; update omits watchStatus when keeping.
      let updatedAnnotation = null;
      if (annotation || watched) {
        updatedAnnotation = await tx.userAnnotation.upsert({
          where: {
            userId_entityType_entityId: { userId, entityType: 'TV', entityId: tvSeriesId },
          },
          create: {
            userId,
            entityType: 'TV',
            entityId: tvSeriesId,
            watchStatus: derived ?? 'WATCHING',
            currentEpisode: watchedCount,
            ...(totalEpisodes > 0 ? { totalEpisodes } : {}),
          },
          update: {
            currentEpisode: watchedCount,
            ...(totalEpisodes > 0 ? { totalEpisodes } : {}),
            ...(keepStatus ? {} : { watchStatus: derived }),
          },
        });
      }

      return {
        watchedCount,
        watchStatus: annotation || watched ? derived : null,
        annotation: updatedAnnotation,
      };
    });

    return NextResponse.json({
      watched,
      watchedCount: result.watchedCount,
      currentEpisode: result.watchedCount,
      watchStatus: result.watchStatus,
      ...(result.annotation ? { annotation: result.annotation } : {}),
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
