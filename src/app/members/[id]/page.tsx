import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { MemberProfile } from '@/features/account/MemberProfile';
import { getMember, getMemberIds } from '@/server/services/members';

export async function generateStaticParams() {
  return (await getMemberIds()).map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<'/members/[id]'>): Promise<Metadata> {
  const member = await getMember((await params).id);
  const t = await getTranslations('metadata');
  return { title: member ? member.firstName : t('member') };
}

export default function Page({ params }: PageProps<'/members/[id]'>) {
  return (
    <Suspense fallback={<div className="wrap main tight skel" style={{ height: 480 }} />}>
      <MemberProfile params={params} />
    </Suspense>
  );
}
