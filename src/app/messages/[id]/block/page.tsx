import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ChatSubPage } from '@/features/messages/ChatSubPage';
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
    <ChatSubPage threadId={id}>
      <BlockForm threadId={id} name={view.other.firstName} activeStay={activeStay} />
    </ChatSubPage>
  );
}

export default function BlockPage(props: PageProps<'/messages/[id]/block'>) {
  return (
    <Suspense
      fallback={
        <ChatSubPage>
          <div className="narrow skel" style={{ height: 280 }} />
        </ChatSubPage>
      }
    >
      <Block {...props} />
    </Suspense>
  );
}
