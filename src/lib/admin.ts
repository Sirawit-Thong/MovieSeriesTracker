import {auth} from '@/lib/auth/config';
import {NextResponse} from 'next/server';

type SessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  role?: string;
  banned?: boolean;
};

/**
 * Check that the current session has ADMIN role.
 * Returns the session user if authorized, or sends a 403 response and returns null.
 */
export async function requireAdmin(): Promise<{user: SessionUser; response?: never} | {user?: never; response: NextResponse}> {
  let session;
  try {
    session = await auth();
  } catch {
    return {response: NextResponse.json({error: 'Internal server error'}, {status: 500})};
  }
  const user = session?.user as SessionUser | undefined;

  if (!user || user.role !== 'ADMIN' || user.banned === true) {
    return {response: NextResponse.json({error: 'Forbidden'}, {status: 403})};
  }

  return {user};
}
