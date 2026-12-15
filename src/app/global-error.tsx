'use client';

import RootFallback from '@/components/shared/RootFallback';

export default function GlobalError({
  reset,
}: {
  error: Error & {digest?: string};
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex items-center justify-center bg-[#0a0a0a] text-[#ededed]">
        <RootFallback kind="error" onReset={reset} />
      </body>
    </html>
  );
}
