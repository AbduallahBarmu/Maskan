import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { BlockForm } from '@/features/messages/BlockForm';
import { activeStayWith, getThread } from '@/server/services/messages';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('threadBlock') };
}

async function Block({ params }: PageProps<'/messages/[id]/block'>) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const member = await getCurrentMember();
  const view = await getThread(member.id, id, now);
  // Only a stay chat has one other person to block.
  if (!view?.other) notFound();
  const activeStay = !!(await activeStayWith(member.id, view.other.id, now));
  return (
    <div className="col-l">
      <BlockForm threadId={id} name={view.other.firstName} activeStay={activeStay} />
    </div>
  );
}

export default function BlockPage(props: PageProps<'/messages/[id]/block'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 280 }} />}>
      <Block {...props} />
    </Suspense>
  );
}
