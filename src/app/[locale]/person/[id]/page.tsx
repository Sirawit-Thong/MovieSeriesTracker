import {cache} from 'react';
import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {setRequestLocale, getTranslations} from 'next-intl/server';
import {prisma} from '@/lib/db';
import PersonDetail from '@/components/person/PersonDetail';
import {getLocalizedField} from '@/lib/ingestion/translation-sync';
import {syncPersonCredits, syncCombinedCredits} from '@/lib/ingestion/credit-sync';
import {fetchAndUpsertPerson} from '@/lib/ingestion/person-sync';
import {TmdbClient} from '@/lib/tmdb/client';

type PersonPageProps = {
  params: Promise<{locale: string; id: string}>;
};

/**
 * Fetch a person by their TMDB ID with all related cast and crew credits.
 * Always re-syncs credits from TMDB to ensure completeness —
 * partial credits from media-credit-sync (when only one movie/TV was visited)
 * would otherwise be treated as "already synced".
 */
const getPersonById = cache(async function getPersonById(id: number, locale: string) {
  const person = await prisma.person.findUnique({
    where: {tmdbId: id},
    select: {
      id: true,
      tmdbId: true,
      biography: true,
      birthday: true,
      placeOfBirth: true,
      lastFetchedAt: true,
      _count: {select: {combinedCredits: true}},
    },
  });

  if (!person) return null;

  const personTranslations = await prisma.translation.findMany({
    where: {entityType: 'person', entityId: person.id},
    select: {id: true},
    take: 1,
  });
  const isStub = !person.biography && !person.birthday && !person.placeOfBirth && personTranslations.length === 0;

  const CREDITS_STALE_MS = 7 * 24 * 60 * 60 * 1000;
  const creditsStale =
    !person.lastFetchedAt ||
    Date.now() - person.lastFetchedAt.getTime() > CREDITS_STALE_MS;

  const hasCombinedCredits = person._count.combinedCredits > 0;

  if (isStub) {
    console.log(`[person-page] Upgrading stub person ${id} to full record`);
    await fetchAndUpsertPerson(person.tmdbId);
  }

  // Re-sync credits from TMDB when: person is a stub, credits are stale,
  // or combinedCredits are missing (e.g. after fetchAndUpsertPerson set lastFetchedAt
  // but credits were never synced). Pass user locale so titles come back in the correct language.
  if (isStub || creditsStale || !hasCombinedCredits) {
    const tmdbLanguage = locale === 'th' ? 'th-TH' : 'en-US';
    const client = new TmdbClient({language: tmdbLanguage});
    const clientEn = new TmdbClient({language: 'en-US'});
    // allSettled: a TMDB/DB failure in credit sync (or details fetch) must
    // render the DB person data instead of 500ing the page.
    const [detailsResult, detailsEnResult, syncResult] = await Promise.allSettled([
      client.getPersonDetails(person.tmdbId, 'combined_credits'),
      tmdbLanguage !== 'en-US'
        ? clientEn.getPersonDetails(person.tmdbId, 'combined_credits')
        : Promise.resolve(null),
      syncPersonCredits(person.tmdbId, client),
    ]);
    if (syncResult.status === 'rejected') {
      console.error(
        `[person-page] syncPersonCredits failed for ${person.tmdbId}:`,
        syncResult.reason instanceof Error ? syncResult.reason.message : String(syncResult.reason),
      );
    }
    const personDetails2 = detailsResult.status === 'fulfilled' ? detailsResult.value : null;
    const personDetailsEn = detailsEnResult.status === 'fulfilled' ? detailsEnResult.value : null;
    if (personDetails2?.combined_credits) {
      try {
        await syncCombinedCredits(
          person.id,
          personDetails2.combined_credits,
          personDetailsEn?.combined_credits ?? undefined,
        );
      } catch (error) {
        console.error(
          `[person-page] syncCombinedCredits failed for ${person.tmdbId}:`,
          error instanceof Error ? error.message : String(error),
        );
      }
    }
  }

  const fullPerson = await prisma.person.findUnique({
    where: {tmdbId: id},
    include: {
      castCredits: {
        include: {
          movie: true,
          tvSeries: true,
        },
        orderBy: {order: 'asc'},
        take: 100,
      },
      crewCredits: {
        include: {
          movie: true,
          tvSeries: true,
        },
        take: 100,
      },
      // Filmography renders every combined credit; the generous cap only
      // bounds pathological payloads.
      combinedCredits: {take: 500},
    },
  });

  if (!fullPerson) return null;

  // Translations stay server-side (localized name/biography below).
  const [externalIds, images, translations, imageGroups] = await Promise.all([
    prisma.externalId.findFirst({
      where: {entityType: 'person', entityId: fullPerson.id},
    }),
    prisma.mediaImage.findMany({
      where: {entityType: 'person', entityId: fullPerson.id},
      orderBy: {voteAverage: 'desc'},
      take: 60,
    }),
    prisma.translation.findMany({
      where: {entityType: 'person', entityId: fullPerson.id},
      select: {iso6391: true, data: true},
    }),
    prisma.mediaImage.groupBy({
      by: ['imageType'],
      where: {entityType: 'person', entityId: fullPerson.id},
      _count: {_all: true},
    }),
  ]);

  const imageCounts = {
    total: imageGroups.reduce((sum, g) => sum + g._count._all, 0),
    backdrop: imageGroups.find((g) => g.imageType === 'backdrop')?._count._all ?? 0,
    poster: imageGroups.find((g) => g.imageType === 'poster')?._count._all ?? 0,
  };

  const localizedTitles: Record<string, string> = {};
  if (fullPerson.combinedCredits.length > 0) {
    const uniqueMediaIds = [...new Set(fullPerson.combinedCredits.map(c => c.mediaId))];
    
    const [movies, tvSeries] = await Promise.all([
      prisma.movie.findMany({
        where: { tmdbId: { in: uniqueMediaIds } },
        select: { id: true, tmdbId: true, title: true },
      }),
      prisma.tvSeries.findMany({
        where: { tmdbId: { in: uniqueMediaIds } },
        select: { id: true, tmdbId: true, name: true },
      }),
    ]);

    const movieMap = new Map(movies.map(m => [m.tmdbId, m]));
    const tvMap = new Map(tvSeries.map(t => [t.tmdbId, t]));

    const movieIds = movies.map(m => m.id);
    const tvIds = tvSeries.map(t => t.id);
    
    const [movieTranslations, tvTranslations] = await Promise.all([
      movieIds.length > 0 ? prisma.translation.findMany({
        where: { entityType: 'movie', entityId: { in: movieIds } },
        select: {entityId: true, iso6391: true, data: true},
      }) : [],
      tvIds.length > 0 ? prisma.translation.findMany({
        where: { entityType: 'tv', entityId: { in: tvIds } },
        select: {entityId: true, iso6391: true, data: true},
      }) : [],
    ]);

    const movieTranslationsByEntity = new Map<number, typeof movieTranslations>();
    for (const t of movieTranslations) {
      const existing = movieTranslationsByEntity.get(t.entityId) || [];
      existing.push(t);
      movieTranslationsByEntity.set(t.entityId, existing);
    }
    const tvTranslationsByEntity = new Map<number, typeof tvTranslations>();
    for (const t of tvTranslations) {
      const existing = tvTranslationsByEntity.get(t.entityId) || [];
      existing.push(t);
      tvTranslationsByEntity.set(t.entityId, existing);
    }

    // Resolve localized titles, keyed by type:tmdbId (movie/TV share tmdbIds)
    const uniqueCredits = [
      ...new Map(
        fullPerson.combinedCredits.map((c) => [`${c.mediaType}:${c.mediaId}`, c]),
      ).values(),
    ];
    for (const credit of uniqueCredits) {
      if (credit.mediaType === 'movie') {
        const movie = movieMap.get(credit.mediaId);
        if (movie) {
          const trans = movieTranslationsByEntity.get(movie.id) || [];
          localizedTitles[`movie:${credit.mediaId}`] = getLocalizedField(trans, locale, 'name', movie.title) ?? movie.title;
        }
      } else if (credit.mediaType === 'tv') {
        const tv = tvMap.get(credit.mediaId);
        if (tv) {
          const trans = tvTranslationsByEntity.get(tv.id) || [];
          localizedTitles[`tv:${credit.mediaId}`] = getLocalizedField(trans, locale, 'name', tv.name) ?? tv.name;
        }
      }
    }
  }

  return {
    ...fullPerson,
    externalIds,
    images,
    imageCounts,
    localizedTitles,
    localized: {
      name: getLocalizedField(translations, locale, 'name', fullPerson.name),
      biography: getLocalizedField(translations, locale, 'biography', fullPerson.biography),
    },
  };
});

export async function generateMetadata({
  params,
}: PersonPageProps): Promise<Metadata> {
  const {locale, id} = await params;
  const personId = Number(id);
  if (!Number.isInteger(personId)) {
    notFound();
  }
  const person = await getPersonById(personId, locale);

  if (!person) {
    const tCommon = await getTranslations({locale, namespace: 'Common'});
    return {title: tCommon('personNotFound')};
  }

  const name = person.localized?.name ?? person.name;
  const biography = person.localized?.biography ?? person.biography;

  return {
    title: `${name} | Movie Series Tracker`,
    description: biography?.slice(0, 160) ?? name,
    openGraph: {
      title: name,
      description: biography ?? undefined,
      images: person.profilePath
        ? [`https://image.tmdb.org/t/p/w780${person.profilePath}`]
        : undefined,
    },
  };
}

export default async function PersonPage({params}: PersonPageProps) {
  const {locale, id} = await params;
  setRequestLocale(locale);

  const personId = Number(id);
  if (!Number.isInteger(personId)) {
    notFound();
  }

  const person = await getPersonById(personId, locale);

  if (!person) {
    notFound();
  }

  return <PersonDetail person={person} locale={locale} />;
}
