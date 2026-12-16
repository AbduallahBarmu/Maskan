import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PlanDetail } from '@/features/plans/PlanDetail';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('plan') };
}

export default function PlanPage({ params }: PageProps<'/plans/[id]'>) {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 420 }} />}>
      <PlanDetail params={params} />
    </Suspense>
  );
}
