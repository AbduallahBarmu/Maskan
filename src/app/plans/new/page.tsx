import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/FormGroup';
import { PostPlanForm } from '@/features/plans/PostPlanForm';
import { canRequestToBook } from '@/lib/booking-rules';
import { routes } from '@/lib/routes';
import { isoDay } from '@/lib/stay-rules';
import { getCurrentMember } from '@/server/services/session';
import { HeldNotice, TurnedOffNotice } from '@/features/safety/StandingBanner';
import { memberMay } from '@/server/services/member-permissions';
import { canAct } from '@/server/services/reports';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('postPlan') };
}

async function PostPlan() {
  await connection();
  const member = await getCurrentMember();
  if (!canRequestToBook(member)) {
    const t = await getTranslations('plans');
    return (
      <div className="narrow card">
        <h1 className="t">{t('gateTitle')}</h1>
        <p>{t('gateBody')}</p>
        <div>
          <Link className="btn btn-teal" href={routes.verify(routes.postPlan)}>
            {t('verify')}
          </Link>
        </div>
      </div>
    );
  }
  if (!canAct(member)) return <HeldNotice />;
  if (!(await memberMay(member, 'postTrips'))) return <TurnedOffNotice />;
  return <PostPlanForm today={isoDay(new Date())} />;
}

export default function PostPlanPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <PostPlan />
    </Suspense>
  );
}
