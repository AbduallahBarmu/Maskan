import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { findByReference, requireStaff } from '@/server/services/admin/core';

/**
 * The top bar's search: a case number opens the case, a booking number the booking;
 * anything else searches members.
 */
async function AdminSearchContent({ searchParams }: PageProps<'/admin/search'>): Promise<null> {
  await connection();
  await requireStaff('search');
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q.trim() : '';
  const found = await findByReference(query);
  if (found) redirect(found);
  redirect(query ? `/admin/users?q=${encodeURIComponent(query)}` : '/admin/users');
}

export default function AdminSearch(props: PageProps<'/admin/search'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminSearchContent {...props} />
    </Suspense>
  );
}
