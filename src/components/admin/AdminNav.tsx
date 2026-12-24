'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

const ICONS = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  profile: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  edit: 'M4 20h4L19.5 8.5a2.1 2.1 0 00-3-3L5 17zM13.5 6.5l3 3',
  film: 'M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16',
  sync: 'M20 12a8 8 0 11-2.3-5.6M20 3v5h-5',
  check: 'M4 12.5l5 5L20 6.5',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18',
  back: 'M15 5l-7 7 7 7',
} as const;

type IconName = keyof typeof ICONS;

function NavIcon({ name }: { name: IconName }) {
  return (
    <svg
      className="h-5 w-5 flex-shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/**
 * Admin section navigation, one element adapting per breakpoint:
 * mobile = horizontally scrollable chips above the content,
 * tablet (md–lg) = icon rail (labels hidden, title carries the name),
 * desktop (lg+) = labelled sidebar. Sticky under the global header.
 */
export default function AdminNav() {
  const t = useTranslations('Admin');
  const pathname = usePathname();

  const links: Array<{ href: string; label: string; icon: IconName; exact?: boolean }> = [
    { href: '/admin', label: t('dashboard.title'), icon: 'grid', exact: true },
    { href: '/admin/users', label: t('sections.users'), icon: 'profile' },
    { href: '/admin/watchlists', label: t('sections.watchlists'), icon: 'list' },
    { href: '/admin/annotations', label: t('sections.annotations'), icon: 'edit' },
    { href: '/admin/media', label: t('sections.media'), icon: 'film' },
    { href: '/admin/sync-history', label: t('sections.syncHistory'), icon: 'sync' },
    { href: '/admin/login-history', label: t('loginHistoryPage.title'), icon: 'check' },
    { href: '/admin/audit-logs', label: t('auditPage.title'), icon: 'globe' },
  ];

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      aria-label={t('dashboard.title')}
      className="scrollbar-hide sticky top-14 z-40 flex gap-2 overflow-x-auto bg-background/95 px-4 py-3 backdrop-blur-sm md:top-16 md:h-[calc(100vh-4rem)] md:w-[68px] md:flex-shrink-0 md:flex-col md:items-stretch md:overflow-visible md:border-r md:border-border md:px-2.5 md:py-4 lg:w-60 lg:px-4"
    >
      {links.map((link) => {
        const active = isActive(link.href, link.exact);
        return (
          <Link
            key={link.href}
            href={link.href}
            title={link.label}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors md:justify-center lg:justify-start ${
              active
                ? 'bg-primary font-semibold text-white'
                : 'text-foreground/70 hover:bg-surface-hover hover:text-white'
            }`}
          >
            <NavIcon name={link.icon} />
            <span className="whitespace-nowrap md:hidden lg:inline">{link.label}</span>
          </Link>
        );
      })}
      <Link
        href="/"
        title={t('back')}
        className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground/70 transition-colors hover:bg-surface-hover hover:text-white md:justify-center md:border-t md:border-border md:pt-4 lg:mt-auto lg:justify-start"
      >
        <NavIcon name="back" />
        <span className="whitespace-nowrap md:hidden lg:inline">{t('back')}</span>
      </Link>
    </nav>
  );
}
