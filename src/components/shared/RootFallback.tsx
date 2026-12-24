'use client';

import { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';

// Root pages (not-found / global-error / offline) render outside the
// [locale] layout, so there is no next-intl provider: the locale comes
// from the NEXT_LOCALE cookie next-intl sets (default cookie name per
// src/i18n/routing.ts, which sets no localeCookie override). Server render
// is English; the effect swaps to Thai when the cookie says so — root
// fallback pages accept that flash.
type RootFallbackKind = 'notFound' | 'error' | 'offline';

const STRINGS: Record<
  RootFallbackKind,
  Record<'en' | 'th', { title: string; message: string; action: string }>
> = {
  notFound: {
    en: {
      title: '404',
      message: 'The page you are looking for does not exist.',
      action: 'Go home',
    },
    th: {
      title: '404',
      message: 'ไม่พบหน้าที่คุณกำลังมองหา',
      action: 'กลับหน้าแรก',
    },
  },
  error: {
    en: {
      title: 'Something went wrong',
      message: 'An unexpected error occurred. Please try again.',
      action: 'Try again',
    },
    th: {
      title: 'เกิดข้อผิดพลาด',
      message: 'เกิดข้อผิดพลาดไม่คาดคิด กรุณาลองอีกครั้ง',
      action: 'ลองอีกครั้ง',
    },
  },
  offline: {
    en: {
      title: 'You are offline',
      message: 'Please check your connection and try again.',
      action: 'Back to Home',
    },
    th: {
      title: 'คุณออฟไลน์อยู่',
      message: 'กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง',
      action: 'กลับหน้าแรก',
    },
  },
};

export default function RootFallback({
  kind,
  onReset,
}: {
  kind: RootFallbackKind;
  onReset?: () => void;
}) {
  // Cookie locale is an external snapshot: server render stays English
  // (getServerSnapshot), then the client snapshot swaps in Thai when the
  // NEXT_LOCALE cookie says so.
  const locale = useSyncExternalStore(
    () => () => {},
    () => {
      const match = document.cookie.match(/(?:^|;\s*)NEXT_LOCALE=([^;]*)/);
      const rawLocale = match ? match[1] : '';
      let cookieLocale = rawLocale;
      try {
        cookieLocale = decodeURIComponent(rawLocale);
      } catch {
        // Malformed % escapes in the cookie: fall back to the raw value.
      }
      return cookieLocale === 'th' ? ('th' as const) : ('en' as const);
    },
    () => 'en' as const,
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const strings = STRINGS[kind][locale];

  if (kind === 'notFound') {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
          <h1 className="mb-4 text-6xl font-bold">{strings.title}</h1>
          <p className="mb-8 text-lg text-[#ededed]/60">{strings.message}</p>
          <Link
            href="/"
            className="inline-block rounded-lg bg-[#e50914] px-6 py-3 font-medium text-white transition-colors hover:bg-[#b20710]"
          >
            {strings.action}
          </Link>
        </div>
      </div>
    );
  }

  if (kind === 'error') {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
          <h1 className="mb-4 text-4xl font-bold">{strings.title}</h1>
          <p className="mx-auto mb-8 max-w-md text-[#ededed]/60">{strings.message}</p>
          <button
            onClick={onReset}
            className="rounded-lg bg-[#e50914] px-6 py-3 font-medium text-white transition-colors hover:bg-[#b20710]"
          >
            {strings.action}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-border bg-surface p-8 text-center">
        <div className="mb-6">
          <svg
            className="h-20 w-20 text-primary"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
            />
          </svg>
        </div>

        <h1 className="mb-4 text-3xl font-bold">{strings.title}</h1>
        <p className="mb-8 max-w-md text-lg text-foreground/70">{strings.message}</p>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 font-medium text-white transition-colors hover:bg-primary-hover"
        >
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125-.504 1.125-1.125V21h4.125c.621 0 1.125-.504 1.125-1.125M6 13.5v1.5c0 .621.504 1.125 1.125 1.125"
            />
          </svg>
          {strings.action}
        </Link>
      </div>
    </div>
  );
}
