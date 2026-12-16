import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { MyStays, MyStaysSkeleton } from '@/features/stays/MyStays';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('trips') };
}

export default function MyStaysPage() {
  return (
    <Suspense fallback={<MyStaysSkeleton />}>
      <MyStays />
    </Suspense>
  );
}
