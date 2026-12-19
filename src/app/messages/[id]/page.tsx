import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ThreadPage } from '@/features/messages/ThreadPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('thread') };
}

async function ChatSkeleton() {
  const t = await getTranslations('messages');
  return (
    <section className="mx-chat" aria-busy="true">
      <div className="mx-head">
        <span className="av skel" />
        <span className="skel" style={{ width: 160 }} />
      </div>
      <div className="mx-bg" role="status">
        <span className="sr-only">{t('loading')}</span>
      </div>
    </section>
  );
}

export default function ChatPage({ params }: PageProps<'/messages/[id]'>) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ThreadPage params={params} />
    </Suspense>
  );
}
