
import { prisma } from '../db';
import type { Genre, WatchProvider } from '../../../generated/prisma/client';

export async function getAllGenres(): Promise<Genre[]> {
  return prisma.genre.findMany({
    orderBy: { name: 'asc' },
  });
}

export async function getGenreById(id: number): Promise<Genre | null> {
  return prisma.genre.findUnique({
    where: { id },
  });
}

export async function getAllWatchProviders(): Promise<WatchProvider[]> {
  return prisma.watchProvider.findMany({
    orderBy: { displayPriority: 'asc' },
  });
}

export async function getWatchProviderById(
  id: number
): Promise<WatchProvider | null> {
  return prisma.watchProvider.findUnique({
    where: { providerId: id },
  });
}

/**
 * Search genres by name using a case-insensitive substring match.
 * Returns matching genres sorted alphabetically.
 */
export async function searchGenres(query: string): Promise<Genre[]> {
  return prisma.genre.findMany({
    where: {
      name: {
        contains: query,
      },
    },
    orderBy: { name: 'asc' },
  });
}
