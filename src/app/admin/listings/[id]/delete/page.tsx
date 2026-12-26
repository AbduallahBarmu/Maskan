import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { DeleteListingForm } from '@/features/admin/ListingForms';
import { AdminHead } from '@/features/admin/ui';
import { requireStaff } from '@/server/services/admin/core';
import { getListingDeletion } from '@/server/services/admin/listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.listing.delete');
  return { title: t('title') };
}

/** What deleting a listing does, then the reason: staff confirm it here, on its own page. */
async function DeleteListingContent({ params }: PageProps<'/admin/listings/[id]/delete'>) {
  await connection();
  const { staff, can } = await requireStaff('deleteListings');
  const { id } = await params;
  const view = await getListingDeletion(staff, id, new Date());
  if (!view) notFound();
  const t = await getTranslations('admin.listing');
  const { listing, host, title, bookings, requests, staying } = view;
  return (
    <>
      <AdminHead
        eyebrow={t('delete.eyebrow', { name: host.firstName, state: t(`state.${listing.state}`) })}
        title={t('delete.ask', { title: listing.draft.title ? title : t('untitled') })}
      />
      <section className="card" style={{ maxWidth: 640 }}>
        <p>{t('delete.body')}</p>
        <ul className="col-s" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          <li>{t('delete.bookings', { count: bookings })}</li>
          <li>{t('delete.requests', { count: requests })}</li>
        </ul>
        {staying.length > 0 && (
          <div className="watch" role="note">
            <div className="col-s">
              <span>{t('delete.staying', { count: staying.length })}</span>
              {can('bookings') &&
                staying.map((s) => (
                  <Link key={s.id} className="link" href={`/admin/bookings/${s.id}`}>
                    {t('delete.openStay', { reference: s.reference })}
                  </Link>
                ))}
            </div>
          </div>
        )}
        <DeleteListingForm id={id} host={host.firstName} />
      </section>
    </>
  );
}

export default function DeleteListingPage(props: PageProps<'/admin/listings/[id]/delete'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <DeleteListingContent {...props} />
    </Suspense>
  );
}
