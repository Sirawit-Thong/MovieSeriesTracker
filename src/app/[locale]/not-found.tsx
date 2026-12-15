import {Link} from '@/i18n/navigation';
import {useTranslations} from 'next-intl';

export default function LocaleNotFound() {
  const t = useTranslations('Common');
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
      <div className="text-center">
        <h1 className="text-6xl font-bold mb-4">404</h1>
        <p className="text-lg text-foreground/60 mb-8">
          {t('pageNotFound')}
        </p>
        <Link
          href="/"
          className="px-6 py-3 bg-primary hover:bg-primary-hover text-white font-medium rounded-lg transition-colors inline-block"
        >
          {t('goHome')}
        </Link>
      </div>
    </div>
  );
}
