import {redirect, notFound} from 'next/navigation';
import {fetchOnMiss} from '@/lib/ingestion/on-demand';

type TmdbTvPageProps = {
  params: Promise<{locale: string; tmdbId: string}>;
};

export default async function TmdbTvPage({params}: TmdbTvPageProps) {
  const {locale, tmdbId} = await params;
  const tmdbIdNum = Number(tmdbId);

  if (!Number.isInteger(tmdbIdNum)) {
    notFound();
  }

  const result = await fetchOnMiss('tv', tmdbIdNum);

  if (!result) {
    notFound();
  }

  redirect(`/${locale}/tv/${result.tmdbId}`);
}
