import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { PostDecide } from '@/features/admin/ContentForms';
import { AdminHead } from '@/features/admin/ui';
import { planReviewText } from '@/lib/post-review';
import { getPlanInReview } from '@/server/services/admin/content';
import { memberName, getStaffViewer } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.planReview');
  return { title: t('metadata') };
}

/** Every travel plan waits for a person before other women see it. */
async function PlanReviewContent({ params }: PageProps<'/admin/content/plan/[id]'>) {
  await connection();
  await getStaffViewer();
  const { id } = await params;
  const plan = await getPlanInReview(id);
  if (!plan) notFound();
  const t = await getTranslations('admin.planReview');
  const ta = await getTranslations('admin.plans');
  const tp = await getTranslations('plans');
  return (
    <>
      <Link className="link" href="/admin/content">
        {t('back')}
      </Link>
      <AdminHead
        eyebrow={t('eyebrow', { name: await memberName(plan.posterId) })}
        title={plan.route.join(' → ')}
      />
      <div className="case">
        <section className="card">
          <dl className="dl">
            <dt>{t('when')}</dt>
            <dd>
              {plan.startDate} – {plan.endDate}
            </dd>
            <dt>{t('purpose')}</dt>
            <dd>
              {tp(`purposes.${plan.purpose}`)} · {tp(`transports.${plan.transport}`)}
            </dd>
            <dt>{t('places')}</dt>
            <dd>{plan.places}</dd>
            <dt>{ta('col.visible')}</dt>
            <dd>{ta(`visibility.${plan.visibility}`)}</dd>
          </dl>
          {plan.description ? (
            <p>{plan.description}</p>
          ) : (
            <p className="muted">{t('noDescription')}</p>
          )}
        </section>
        <aside className="col">
          <section className="card">
            <h2 className="t2">{t('decide')}</h2>
            <PostDecide kind="plan" id={plan.id} seen={planReviewText(plan)} />
          </section>
        </aside>
      </div>
    </>
  );
}

export default function PlanReview(props: PageProps<'/admin/content/plan/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <PlanReviewContent {...props} />
    </Suspense>
  );
}
