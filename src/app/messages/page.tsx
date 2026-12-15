import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ComingSoon } from '@/components/ComingSoon';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('messages') };
}

export default function MessagesPage() {
  return <ComingSoon page="messages" activeTab="messages" />;
}
