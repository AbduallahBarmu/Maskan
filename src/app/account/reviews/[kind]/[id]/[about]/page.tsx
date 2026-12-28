import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Avatar } from '@/components/Avatar';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { ReviewForm } from '@/features/reviews/ReviewForm';
import { formatDayMonth } from '@/lib/listings';
import { editHoursLeft } from '@/lib/review-rules';
import { routes } from '@/lib/routes';
import { TurnedOffNotice } from '@/features/safety/StandingBanner';
import { memberMay } from '@/server/services/member-permissions';
import { getSlot, isFutureStay } from '@/server/services/reviews';
import { getCurrentMember } from '@/server/services/session';
import type { ReviewSubjectKind } from '@/types/review';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reviews');
  return { title: t('title') };
}

const kinds: ReviewSubjectKind[] = ['stay', 'plan', 'event'];

/** Write her review, or edit it within 48 hours; otherwise say why not. */
async function WriteReview({ params }: PageProps<'/account/reviews/[kind]/[id]/[about]'>) {
  await connection();
  const now = new Date();
  const { kind, id, about } = await params;
  if (!kinds.includes(kind as ReviewSubjectKind)) notFound();
  const member = await getCurrentMember();
  const t = await getTranslations('reviews');
  const slot = await getSlot(member.id, kind as ReviewSubjectKind, id, about, now);

  let body;
  if (!slot) {
    if (kind === 'stay' && (await isFutureStay(member.id, id, now))) {
      body = (
        <section className="card">
          <h1 className="t2">{t('tooEarlyTitle')}</h1>
          <p>{t('tooEarlyBody')}</p>
          <div className="row">
            <Link className="btn btn-line" href={routes.report()}>
              {t('reportInstead')}
            </Link>
            <Link className="btn btn-ghost" href={routes.stay(id)}>
              {t('goBack')}
            </Link>
          </div>
        </section>
      );
    } else {
      notFound();
    }
  } else {
    const mine = slot.mine;
    const hoursLeft = mine ? editHoursLeft(mine, now) : 0;
    const header = (
      <section className="card row" style={{ flexFlow: 'row nowrap' }}>
        <Avatar name={slot.aboutName} verified />
        <div className="col-s" style={{ gap: 0 }}>
          <span className="strong">{slot.kind === 'event' ? slot.title : slot.aboutName}</span>
          <span className="muted">{slot.kind === 'event' ? slot.aboutName : slot.title}</span>
          <span className="meta">{t('completed', { date: formatDayMonth(slot.endDate) })}</span>
        </div>
      </section>
    );
    if (mine?.deleted) {
      body = (
        <section className="card">
          <h1 className="t2">{t('alreadyTitle')}</h1>
          <p>{t('alreadyBody')}</p>
          <Link className="btn btn-line" href={routes.accountReviews}>
            {t('back')}
          </Link>
        </section>
      );
    } else if (mine?.removed) {
      body = (
        <section className="card">
          <h1 className="t2">{t('removedTitle')}</h1>
          <p>{t('removedBody')}</p>
          <div className="row">
            <Link className="btn btn-line" href={routes.reviewAppeal(mine.id)}>
              {t('removedOpen')}
            </Link>
            <Link className="btn btn-ghost" href={routes.accountReviews}>
              {t('back')}
            </Link>
          </div>
        </section>
      );
    } else if (mine && hoursLeft === 0) {
      body = (
        <section className="card">
          <h1 className="t2">{t('lockedTitle')}</h1>
          <p>{t('lockedBody')}</p>
          <div className="row">
            <Link className="btn btn-line" href={routes.report({ kind: 'general' })}>
              {t('reportInstead')}
            </Link>
            <Link className="btn btn-ghost" href={routes.accountReviews}>
              {t('back')}
            </Link>
          </div>
        </section>
      );
    } else if (!mine && slot.window === 'tooEarly') {
      body = (
        <section className="card">
          <h1 className="t2">{t('tooEarlyTitle')}</h1>
          <p>{t('tooEarlyBody')}</p>
          <Link className="btn btn-line" href={routes.accountReviews}>
            {t('back')}
          </Link>
        </section>
      );
    } else if (!mine && slot.window === 'closed') {
      body = (
        <section className="card">
          <h1 className="t2">{t('closedTitle')}</h1>
          <p>{t('closedBody')}</p>
          <Link className="btn btn-line" href={routes.accountReviews}>
            {t('back')}
          </Link>
        </section>
      );
    } else if (!mine && !(await memberMay(member, 'writeReviews'))) {
      body = <TurnedOffNotice />;
    } else {
      body = (
        <ReviewForm
          headings={{ new: t(`heading.${slot.kind}`), edit: t('headingEdit') }}
          header={header}
          kind={slot.kind}
          subjectId={slot.subjectId}
          aboutId={slot.aboutId}
          role={slot.role}
          twoWay={slot.twoWay}
          existing={
            mine
              ? {
                  id: mine.id,
                  rating: mine.rating,
                  again: mine.again,
                  text: mine.text,
                  hoursLeft,
                }
              : undefined
          }
        />
      );
    }
  }
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">{body}</div>
      </main>
    </SiteShell>
  );
}

export default function WriteReviewPage(props: PageProps<'/account/reviews/[kind]/[id]/[about]'>) {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <WriteReview {...props} />
    </Suspense>
  );
}
