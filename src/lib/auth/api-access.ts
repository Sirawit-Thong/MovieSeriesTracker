// Pure predicate for the proxy (src/proxy.ts) banned-account /api block.
// Banned users are blocked from every /api/* route except /api/auth/*,
// which must stay reachable so they can sign out / hit session endpoints.
export function shouldBlockBannedApi(pathname: string, banned: boolean | undefined): boolean {
  if (banned !== true) return false;
  if (!pathname.startsWith('/api/')) return false;
  if (pathname.startsWith('/api/auth/')) return false;
  return true;
}
