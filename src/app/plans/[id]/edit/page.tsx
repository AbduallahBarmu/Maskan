import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/FormGroup';
import { PostPlanForm } from '@/features/plans/PostPlanForm';
import { HeldNotice } from '@/features/safety/StandingBanner';
import { isoDay } from '@/lib/stay-rules';
import { getPlanToEdit } from '@/server/services/plans';
import { canAct } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('plans.form');
  return { title: t('editTitle') };
}

/** Only the poster, and only before the plan ends. */
async function EditPlan({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const member = await getCurrentMember();
  const now = new Date();
  const input = await getPlanToEdit(member.id, id, now);
  if (!input) notFound();
  if (!canAct(member)) return <HeldNotice />;
  return <PostPlanForm today={isoDay(now)} editing={{ id, input }} />;
}

export default function EditPlanPage({ params }: PageProps<'/plans/[id]/edit'>) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <EditPlan params={params} />
    </Suspense>
  );
}
