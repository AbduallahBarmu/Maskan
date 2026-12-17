import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { CreateEventForm } from '@/features/events/CreateEventForm';
import { HeldNotice } from '@/features/safety/StandingBanner';
import { isoDay } from '@/lib/stay-rules';
import { getEventToEdit } from '@/server/services/events';
import { canAct } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('events.form');
  return { title: t('editTitle') };
}

/** Only the organizer, and only before the event happens. */
async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const member = await getCurrentMember();
  const input = await getEventToEdit(member.id, id);
  if (!input) notFound();
  if (!canAct(member)) return <HeldNotice />;
  return <CreateEventForm today={isoDay(new Date())} reviewed={false} editing={{ id, input }} />;
}

export default function EditEventPage({ params }: PageProps<'/events/[id]/edit'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 480 }} />}>
      <EditEvent params={params} />
    </Suspense>
  );
}
