import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { StayDetail } from '@/features/stays/StayDetail';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('stayPage') };
}

export default function StayPage({ params }: PageProps<'/account/stays/[id]'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 420 }} />}>
      <StayDetail params={params} />
    </Suspense>
  );
}
