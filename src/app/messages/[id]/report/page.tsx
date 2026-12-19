import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ChatSubPage } from '@/features/messages/ChatSubPage';
import { ReportForm } from '@/features/messages/ReportForm';
import { getThread } from '@/server/services/messages';
import { getCurrentMember } from '@/server/services/session';
import { MASKAN_SENDER } from '@/lib/message-rules';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('threadReport') };
}

async function Report({ params, searchParams }: PageProps<'/messages/[id]/report'>) {
  await connection();
  const { id } = await params;
  const { message } = await searchParams;
  const member = await getCurrentMember();
  const view = await getThread(member.id, id, new Date());
  if (!view) notFound();
  const t = await getTranslations('messages');
  // Notices from Maskan are not anyone's to report.
  const fromOthers = view.thread.messages.filter(
    (m) => m.senderId !== member.id && m.senderId !== MASKAN_SENDER,
  );
  const wanted = Array.isArray(message) ? message[0] : message;
  // The message she chose, or the latest from the others.
  const target = fromOthers.find((m) => m.id === wanted) ?? fromOthers.at(-1);

  return (
    <ChatSubPage threadId={id}>
      <div className="narrow col">
        <h1 className="d2">{t('reportTitle')}</h1>
        {target ? (
          <>
            <section className="card" aria-label={t('reportedMessage')}>
              <div className="msg them">
                <span className="strong">{view.members[target.senderId]?.firstName}</span>
                <p>{target.body}</p>
              </div>
            </section>
            <ReportForm
              threadId={id}
              messageId={target.id}
              canBlock={!!view.other && !view.blocked}
            />
          </>
        ) : (
          <p className="card">{t('nothingToReport')}</p>
        )}
      </div>
    </ChatSubPage>
  );
}

export default function ReportPage(props: PageProps<'/messages/[id]/report'>) {
  return (
    <Suspense
      fallback={
        <ChatSubPage>
          <div className="narrow skel" style={{ height: 360 }} />
        </ChatSubPage>
      }
    >
      <Report {...props} />
    </Suspense>
  );
}
