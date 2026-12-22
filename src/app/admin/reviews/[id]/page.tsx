import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { ReviewDecide, ReviewRestore } from '@/features/admin/ReviewForms';
import { AdminHead, DoneNote } from '@/features/admin/ui';
import { getStaffNames, requireStaff } from '@/server/services/admin/core';
import { getStaffReview } from '@/server/services/admin/reviews';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.reviews');
  return { title: t('metadata') };
}

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));

/** One review: her words, the reports about it, and whether it stays. */
async function ReviewContent({ params, searchParams }: PageProps<'/admin/reviews/[id]'>) {
  await connection();
  const { staff } = await requireStaff('reviews');
  const { id } = await params;
  const view = await getStaffReview(staff, id, new Date());
  if (!view) notFound();
  const t = await getTranslations('admin.reviews');
  const te = await getTranslations('admin.errors');
  const tc = await getTranslations('messages.categories');
  const staffName = await getStaffNames();
  const { done } = await searchParams;
  const doneKey = typeof done === 'string' && t.has(`done.${done}` as never) ? done : null;
  const { review, status, reports, removal } = view;
  return (
    <>
      <Link className="link" href={`/admin/users/${review.authorId}`}>
        {t('back', { name: view.authorName })}
      </Link>
      <AdminHead
        eyebrow={t('eyebrow', { author: view.authorName })}
        title={t('title', { name: view.aboutName })}
      >
        <span className={status === 'published' ? 'tag tag-teal' : 'tag tag-grey'}>
          {t(`status.${status}`)}
        </span>
      </AdminHead>
      {doneKey && <DoneNote>{t(`done.${doneKey}` as 'done.keep')}</DoneNote>}
      <div className="case">
        <div className="col">
          <section className="card" aria-label={t('metadata')}>
            <dl className="dl">
              <dt>{t('rating')}</dt>
              <dd>{t('of5', { rating: review.rating })}</dd>
              <dt>{t('met')}</dt>
              <dd>{view.title}</dd>
              <dt>{t('written')}</dt>
              <dd>{day(review.createdAt)}</dd>
            </dl>
            <blockquote className="note" style={{ margin: 0 }}>
              <span>“{review.text}”</span>
            </blockquote>
            {review.reply && (
              <div className="col-s" style={{ gap: 4 }}>
                <span className="lbl">{t('reply', { name: view.aboutName })}</span>
                <p>{review.reply.text}</p>
              </div>
            )}
          </section>
          {reports.length > 0 && (
            <section className="card" aria-labelledby="reports-title">
              <h2 className="t2" id="reports-title">
                {t('reports', { count: reports.length })}
              </h2>
              {reports.map((r) => (
                <div key={r.id} className="col-s" style={{ gap: 4 }}>
                  <span>
                    <Link className="link" href={`/admin/reports/${r.id}`}>
                      {r.reference}
                    </Link>{' '}
                    · {tc(r.category)}
                  </span>
                  {r.details && <p>“{r.details}”</p>}
                </div>
              ))}
            </section>
          )}
        </div>
        <aside className="col">
          {removal && (
            <section className="card" aria-labelledby="removal-title">
              <h2 className="t2" id="removal-title">
                {t('status.removed')}
              </h2>
              <span className="muted">
                {t('byOn', { name: staffName(removal.by), date: day(removal.at) })}
              </span>
              {removal.reason && <p>“{removal.reason}”</p>}
            </section>
          )}
          <section className="card" aria-labelledby="decide-title">
            <h2 className="t2" id="decide-title">
              {t('decide')}
            </h2>
            {status !== 'removed' ? (
              <ReviewDecide id={id} reported={reports.length > 0} />
            ) : view.restoreBlocked ? (
              <p>{te(view.restoreBlocked)}</p>
            ) : (
              <ReviewRestore id={id} />
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

export default function ReviewPage(props: PageProps<'/admin/reviews/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <ReviewContent {...props} />
    </Suspense>
  );
}
