import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SiteShell } from '@/components/SiteShell';
import { VerifyFlow } from '@/features/account/VerifyFlow';
import { getCurrentMember } from '@/server/services/session';
import { checkState } from '@/server/services/verification';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('verify') };
}

/** Where her ID check stands decides which step she sees first. */
async function Flow() {
  const member = await getCurrentMember();
  return <VerifyFlow initial={await checkState(member)} />;
}

export default function VerifyPage() {
  return (
    <SiteShell>
      <main className="wrap main tight">
        {/* Reads who is signed in and ?next=, so it streams in after the static shell. */}
        <Suspense fallback={<div className="narrow skel" style={{ height: 320 }} />}>
          <Flow />
        </Suspense>
      </main>
    </SiteShell>
  );
}
