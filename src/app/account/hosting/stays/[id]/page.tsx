import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { HostStayDetail } from '@/features/hosting/HostStayDetail';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('hostingStay') };
}

export default function HostStayPage({ params }: PageProps<'/account/hosting/stays/[id]'>) {
  return (
    <Suspense fallback={<div className="narrow skel" style={{ height: 420 }} />}>
      <HostStayDetail params={params} />
    </Suspense>
  );
}
