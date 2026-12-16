import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PlansFeed, PlansSkeleton } from '@/features/plans/PlansFeed';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('plans') };
}

export default function PlansPage({ searchParams }: PageProps<'/plans'>) {
  return (
    <Suspense fallback={<PlansSkeleton />}>
      <PlansFeed searchParams={searchParams} />
    </Suspense>
  );
}
