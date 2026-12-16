import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { EventsList, EventsSkeleton } from '@/features/events/EventsList';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('events') };
}

export default function EventsPage({ searchParams }: PageProps<'/events'>) {
  return (
    <Suspense fallback={<EventsSkeleton />}>
      <EventsList searchParams={searchParams} />
    </Suspense>
  );
}
