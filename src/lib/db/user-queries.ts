
import {prisma} from '../db';
import type {WatchStatus} from '../../../generated/prisma/client';


export async function getAnnotation(
  userId: string,
  entityType: string,
  entityId: number
) {
  return prisma.userAnnotation.findUnique({
    where: {
      userId_entityType_entityId: {userId, entityType, entityId},
    },
  });
}

export async function getUserAnnotations(
  userId: string,
  filters?: {status?: WatchStatus; entityType?: string}
) {
  return prisma.userAnnotation.findMany({
    where: {
      userId,
      ...(filters?.status ? {watchStatus: filters.status} : {}),
      ...(filters?.entityType ? {entityType: filters.entityType} : {}),
    },
    orderBy: {updatedAt: 'desc'},
  });
}

/**
 * Create or update an annotation for a specific entity.
 * Uses Prisma upsert to handle the unique constraint on [userId, entityType, entityId].
 */
export async function upsertAnnotation(
  userId: string,
  entityType: string,
  entityId: number,
  data: {
    watchStatus?: WatchStatus | null;
    personalRating?: number | null;
    currentEpisode?: number | null;
    totalEpisodes?: number | null;
    notes?: string | null;
    watchDate?: Date | null;
  }
) {
  const createData = {
    ...data,
    ...(data.watchStatus === undefined ? {watchStatus: 'WANT_TO_WATCH' as const} : {}),
  };
  return prisma.userAnnotation.upsert({
    where: {
      userId_entityType_entityId: {userId, entityType, entityId},
    },
    create: {
      userId,
      entityType,
      entityId,
      ...createData,
    },
    update: {
      ...data,
    },
  });
}

export async function deleteAnnotation(id: number) {
  return prisma.userAnnotation.delete({where: {id}});
}


export async function getWatchlists(userId: string) {
  return prisma.watchlist.findMany({
    where: {userId},
    include: {
      _count: {select: {items: true}},
      // Additive (entityType/entityId only) so the detail-page picker can
      // derive membership from the single GET /api/watchlists response
      // instead of one GET per list. Existing consumers ignore `items`.
      items: {select: {entityType: true, entityId: true}},
    },
    orderBy: {updatedAt: 'desc'},
  });
}

export async function getWatchlistWithItems(id: number) {
  return prisma.watchlist.findUnique({
    where: {id},
    include: {
      items: {
        orderBy: {createdAt: 'desc'},
      },
    },
  });
}

export async function createWatchlist(
  userId: string,
  data: {name: string; description?: string | null}
) {
  return prisma.watchlist.create({
    data: {
      userId,
      ...data,
    },
  });
}

export async function updateWatchlist(
  id: number,
  data: {name?: string; description?: string | null}
) {
  return prisma.watchlist.update({
    where: {id},
    data,
  });
}

export async function deleteWatchlist(id: number) {
  return prisma.watchlist.delete({where: {id}});
}

export async function addWatchlistItem(
  watchlistId: number,
  entityType: string,
  entityId: number
) {
  return prisma.watchlistItem.create({
    data: {
      watchlistId,
      entityType,
      entityId,
    },
  });
}

export async function removeWatchlistItem(
  watchlistId: number,
  entityType: string,
  entityId: number
) {
  return prisma.watchlistItem.delete({
    where: {
      watchlistId_entityType_entityId: {watchlistId, entityType, entityId},
    },
  });
}
