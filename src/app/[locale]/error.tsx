'use client';

import {useTranslations} from 'next-intl';

export default function LocaleError({
  reset,
}: {
  error: Error & {digest?: string};
  reset: () => void;
}) {
  const t = useTranslations('Common');
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-4">{t('error')}</h1>
        <p className="text-foreground/60 mb-8 max-w-md mx-auto">
          {t('unexpectedError')}
        </p>
        <button
          onClick={reset}
          className="px-6 py-3 bg-primary hover:bg-primary-hover text-white font-medium rounded-lg transition-colors"
        >
          {t('tryAgain')}
        </button>
      </div>
    </div>
  );
}
