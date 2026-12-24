'use client';

import type { ReactNode } from 'react';
import { usePathname } from '@/i18n/navigation';

// Routes that render full-screen on mobile (auth forms, search) — the fixed
// bottom nav is hidden there (see BottomNav), so they also skip the bottom
// padding reserved for it. Everything else keeps pb-14 on mobile only.
const NO_BOTTOM_NAV_PREFIXES = ['/login', '/register', '/search'];

export default function MainShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const bare = NO_BOTTOM_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  return <main className={`flex-1 pt-14 md:pt-16 ${bare ? '' : 'pb-14 md:pb-0'}`}>{children}</main>;
}
