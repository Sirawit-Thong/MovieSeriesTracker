import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/config';
import AdminNav from '@/components/admin/AdminNav';

// Server-side admin gate — any page under /admin renders through here first
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  const role = (session?.user as Record<string, unknown> | undefined)?.role;

  if (!session?.user || role !== 'ADMIN') {
    redirect('/');
  }

  return (
    <div className="md:flex">
      <AdminNav />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
