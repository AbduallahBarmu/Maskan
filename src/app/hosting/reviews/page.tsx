import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Avatar } from '@/components/Avatar';
import { HostingHeader } from '@/features/hosting/HostingHeader';
import Link from 'next/link';
import { ReplyForm } from '@/features/reviews/ReplyForm';
import { ReviewCard } from '@/features/reviews/ReviewCard';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getDashboard } from '@/server/services/hosting';
import { getReviewsAbout, getSlotsToReview, summarise } from '@/server/services/reviews';
import { getHostingMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingReviews') };
}

/** Reviews from her guests, with one reply each, and the guests she still has to review. */
async function HostReviews() {
  await connection();
  const now = new Date();
  const t = await getTranslations('hosting.reviews');
  const tr = await getTranslations('reviews');
  const host = await getHostingMember();
  const { staysHosted } = await getDashboard(host.id, now);
  const about = await getReviewsAbout(host.id, now);
  const { count, average } = summarise(about);
  const toReview = (await getSlotsToReview(host.id, now)).filter((s) => s.role === 'host');
  return (
    <div className="col-l">
      <HostingHeader title={t('title')} />
      <section className="card">
        <p className="strong">
          {average !== null ? `${tr('summary', { average, count })} · ` : ''}
          {t('summary', { count: staysHosted })}
        </p>
        {toReview.map((slot) => (
          <div key={slot.subjectId} className="li">
            <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
              <Avatar name={slot.aboutName} verified />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="strong">{slot.aboutName}</span>
                <span className="muted">
                  {tr('ended.stay', { date: formatDayMonth(slot.endDate) })} ·{' '}
                  {tr('daysLeft', { count: slot.daysLeft })}
                </span>
              </div>
            </div>
            <Link
              className="btn btn-teal btn-sm"
              href={routes.writeReview('stay', slot.subjectId, slot.aboutId)}
              aria-label={tr('writeLabel', { name: slot.aboutName })}
            >
              {tr('write')}
            </Link>
          </div>
        ))}
      </section>
      {about.length === 0 && <p className="muted">{tr('noneYet')}</p>}
      {about.map((view) => (
        <ReviewCard
          key={view.review.id}
          view={view}
          actions={
            view.review.reply ? null : (
              <ReplyForm reviewId={view.review.id} authorName={view.authorName} />
            )
          }
        />
      ))}
    </div>
  );
}

export default function HostReviewsPage() {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 240 }} />}>
      <HostReviews />
    </Suspense>
  );
}
