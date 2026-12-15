// Client IP for rate limiting. Preference order: first hop of the
// spoof-proof `x-vercel-forwarded-for` (set by Vercel's edge), then
// `x-real-ip`, then the first hop of `x-forwarded-for` (client-spoofable,
// last resort only), then 'anonymous'.
export function getClientIp(headers: { get(name: string): string | null }): string {
  return (
    firstHop(headers.get('x-vercel-forwarded-for')) ??
    firstHop(headers.get('x-real-ip')) ??
    firstHop(headers.get('x-forwarded-for')) ??
    'anonymous'
  );
}

function firstHop(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(',')[0]?.trim();
  return first ? first : null;
}
