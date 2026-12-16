import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ThreadPage } from '@/features/messages/ThreadPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('thread') };
}

export default function ChatPage({ params }: PageProps<'/messages/[id]'>) {
  return (
    <Suspense fallback={<div className="skel" style={{ height: 480 }} />}>
      <ThreadPage params={params} />
    </Suspense>
  );
}
