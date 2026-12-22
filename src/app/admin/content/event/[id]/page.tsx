import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { PostDecide } from '@/features/admin/ContentForms';
import { AdminHead } from '@/features/admin/ui';
import { eventReviewText } from '@/lib/post-review';
import { getEventInReview } from '@/server/services/admin/content';
import { memberName, getStaffViewer } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.event');
  return { title: t('metadata') };
}

/** Every event waits for a person (D-18). */
async function EventReviewContent({ params }: PageProps<'/admin/content/event/[id]'>) {
  await connection();
  await getStaffViewer();
  const { id } = await params;
  const event = await getEventInReview(id);
  if (!event) notFound();
  const t = await getTranslations('admin.event');
  return (
    <>
      <Link className="link" href="/admin/content">
        {t('back')}
      </Link>
      <AdminHead
        eyebrow={t('eyebrow', { name: await memberName(event.organizerId) })}
        title={event.title}
      />
      <div className="case">
        <section className="card">
          <dl className="dl">
            <dt>{t('when')}</dt>
            <dd>
              {event.date} · {event.startTime}
            </dd>
            <dt>{t('where')}</dt>
            <dd>
              {event.area}, {event.city}
            </dd>
            <dt>{t('meetingPoint')}</dt>
            <dd>{event.meetingPoint}</dd>
            <dt>{t('places')}</dt>
            <dd>{event.capacity}</dd>
          </dl>
          <p>{event.description}</p>
        </section>
        <aside className="col">
          <section className="card">
            <h2 className="t2">{t('decide')}</h2>
            <PostDecide kind="event" id={event.id} seen={eventReviewText(event)} />
          </section>
        </aside>
      </div>
    </>
  );
}

export default function EventReview(props: PageProps<'/admin/content/event/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <EventReviewContent {...props} />
    </Suspense>
  );
}
