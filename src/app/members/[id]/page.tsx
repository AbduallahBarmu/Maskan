import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { MemberProfile } from '@/features/account/MemberProfile';
import { getMember } from '@/server/services/members';

// No generateStaticParams: members live in the database, so each profile renders at
// request time, behind the Suspense below.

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
