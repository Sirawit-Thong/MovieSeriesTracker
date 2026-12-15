// Library Save API Route
// POST /api/library/save — fetch entity from TMDB if needed, add to user's library

import {NextResponse} from 'next/server';
import {auth} from '@/lib/auth/config';
import {fetchOnMiss} from '@/lib/ingestion/on-demand';
import {upsertAnnotation} from '@/lib/db/user-queries';
import type {WatchStatus} from '../../../../../generated/prisma/client';

const VALID_ENTITY_TYPES = ['movie', 'tv'] as const;
const VALID_WATCH_STATUSES = ['WATCHED', 'WATCHING', 'WANT_TO_WATCH', 'DROPPED'] as const;

export async function POST(request: Request) {
  let session;
  try {
    session = await auth();
  } catch {
    return NextResponse.json({error: 'Internal server error'}, {status: 500});
  }
  if (!session?.user?.id) {
    return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  }
  const userId = session.user.id;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({error: 'Invalid JSON body'}, {status: 400});
  }

  const {entityType, tmdbId, watchStatus} = body;

  const normalizedEntityType =
    typeof entityType === 'string' ? entityType.toLowerCase() : '';
  if (!VALID_ENTITY_TYPES.includes(normalizedEntityType as typeof VALID_ENTITY_TYPES[number])) {
    return NextResponse.json(
      {error: `Invalid entityType: ${entityType}. Must be one of: MOVIE, TV, movie, tv`},
      {status: 400}
    );
  }
  const fetchEntityType = normalizedEntityType as 'movie' | 'tv';

  if (typeof tmdbId !== 'number' || !Number.isInteger(tmdbId) || tmdbId <= 0) {
    return NextResponse.json(
      {error: 'tmdbId is required and must be a positive integer'},
      {status: 400}
    );
  }

  if (
    watchStatus !== undefined &&
    watchStatus !== null &&
    !VALID_WATCH_STATUSES.includes(watchStatus as typeof VALID_WATCH_STATUSES[number])
  ) {
    return NextResponse.json(
      {error: `Invalid watchStatus: ${watchStatus}. Must be one of: ${VALID_WATCH_STATUSES.join(', ')}`},
      {status: 400}
    );
  }
  const status = (watchStatus as WatchStatus) || 'WANT_TO_WATCH';

  // Fetch entity from TMDB if not in DB yet
  let result;
  try {
    result = await fetchOnMiss(fetchEntityType, tmdbId);
  } catch {
    return NextResponse.json(
      {error: 'Failed to fetch entity from TMDB'},
      {status: 502}
    );
  }
  if (!result) {
    return NextResponse.json(
      {error: 'Failed to fetch entity from TMDB'},
      {status: 502}
    );
  }

  // Upsert annotation (add to library)
  try {
    const annotation = await upsertAnnotation(
      userId,
      fetchEntityType.toUpperCase(),
      result.dbId,
      {watchStatus: status}
    );

    return NextResponse.json(annotation, {status: 200});
  } catch {
    return NextResponse.json(
      {error: 'Failed to save to library'},
      {status: 500}
    );
  }
}
