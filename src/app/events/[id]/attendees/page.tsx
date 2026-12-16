import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Attendees } from '@/features/events/Attendees';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('eventAttendees') };
}

export default function AttendeesPage({ params }: PageProps<'/events/[id]/attendees'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 420 }} />}>
      <Attendees params={params} />
    </Suspense>
  );
}
