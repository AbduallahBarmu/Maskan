import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Calendar } from '@/features/hosting/Calendar';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingCalendar') };
}

export default function CalendarPage({ searchParams }: PageProps<'/account/hosting/calendar'>) {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 320 }} />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}
