import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { EventDetail } from '@/features/events/EventDetail';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('event') };
}

export default function EventPage({ params }: PageProps<'/events/[id]'>) {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 420 }} />}>
      <EventDetail params={params} />
    </Suspense>
  );
}
