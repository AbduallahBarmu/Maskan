import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { ReviewCard } from '@/features/reviews/ReviewCard';
import { DecisionAppeal } from '@/features/safety/DecisionAppeal';
import { routes } from '@/lib/routes';
import { getDecisionAppeal } from '@/server/services/reports';
import { getReviewForAuthor } from '@/server/services/reviews';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reviews');
  return { title: t('removedTitle') };
}

/** A review of hers that staff removed: why, her words, and her one appeal. */
async function RemovedReview({ params }: PageProps<'/account/reviews/appeal/[id]'>) {
  await connection();
  const { id } = await params;
  const member = await getCurrentMember();
  const view = await getReviewForAuthor(member.id, id, new Date());
  if (!view) notFound();
  // An old message about it still opens here once the review is back.
  if (!view.review.removed) redirect(routes.accountReviews);
  const t = await getTranslations('reviews');
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('removedTitle')}</h1>
          <section className="card">
            {view.removedReason && <p>{t('removedWhy', { reason: view.removedReason })}</p>}
            <p className="muted">{t('removed')}</p>
          </section>
          <h2 className="h4">{t('removedYours', { name: view.aboutName })}</h2>
          <ReviewCard view={view} reportable={false} />
          <DecisionAppeal
            appeal={await getDecisionAppeal(member.id, 'review', id)}
            kind="review"
            id={id}
          />
          <div>
            <Link className="btn btn-ghost" href={routes.accountReviews}>
              {t('back')}
            </Link>
          </div>
        </div>
      </main>
    </SiteShell>
  );
}

export default function RemovedReviewPage(props: PageProps<'/account/reviews/appeal/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <RemovedReview {...props} />
    </Suspense>
  );
}
