import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ComingSoon } from '@/components/ComingSoon';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('accountReviews') };
}

export default function ReviewsPage() {
  return <ComingSoon page="accountReviews" activeTab="account" />;
}
