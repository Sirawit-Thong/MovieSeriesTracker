import {redirect, notFound} from 'next/navigation';
import {fetchOnMiss} from '@/lib/ingestion/on-demand';

type TmdbPersonPageProps = {
  params: Promise<{locale: string; tmdbId: string}>;
};

export default async function TmdbPersonPage({params}: TmdbPersonPageProps) {
  const {locale, tmdbId} = await params;
  const tmdbIdNum = Number(tmdbId);

  if (!Number.isInteger(tmdbIdNum)) {
    notFound();
  }

  const result = await fetchOnMiss('person', tmdbIdNum);

  if (!result) {
    notFound();
  }

  redirect(`/${locale}/person/${result.tmdbId}`);
}
