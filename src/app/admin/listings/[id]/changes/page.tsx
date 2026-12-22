import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { requireStaff } from '@/server/services/admin/core';
import { ChangesForm } from '@/features/admin/ListingForms';
import { AdminHead } from '@/features/admin/ui';
import { getListingReview } from '@/server/services/admin/listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.listing');
  return { title: t('askChanges') };
}

/** Suggested fixes come from what the review found: risky photos, missing answers. */
async function ListingChangesContent({ params }: PageProps<'/admin/listings/[id]/changes'>) {
  await connection();
  await requireStaff('listings');
  const { id } = await params;
  const view = await getListingReview(id, new Date());
  if (!view || view.listing.state !== 'underReview') notFound();
  const t = await getTranslations('admin.listing');
  const d = view.listing.draft;
  const suggestions = [
    ...view.watchPhotos.map((n) => t('suggest.photo', { n })),
    ...(d.whoLivesHere ? [] : [t('suggest.whoLives')]),
    ...(d.masjidMinutes ? [] : [t('suggest.masjid')]),
  ];
  return (
    <>
      <AdminHead eyebrow={d.title} title={t('changesTitle', { name: view.host.firstName })} />
      <section className="card" style={{ maxWidth: 640 }}>
        <ChangesForm id={id} host={view.host.firstName} suggestions={suggestions} />
      </section>
    </>
  );
}

export default function ListingChanges(props: PageProps<'/admin/listings/[id]/changes'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <ListingChangesContent {...props} />
    </Suspense>
  );
}
