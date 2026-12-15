import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ComingSoon } from '@/components/ComingSoon';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('accountPrivacy') };
}

export default function PrivacyPage() {
  return <ComingSoon page="accountPrivacy" activeTab="account" />;
}
