import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { SiteShell } from '@/components/SiteShell';
import { VerifyFlow } from '@/features/account/VerifyFlow';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('verify') };
}

export default function VerifyPage() {
  return (
    <SiteShell variant="member">
      <main className="wrap main tight">
        {/* VerifyFlow reads ?next=, so it streams in after the static shell. */}
        <Suspense fallback={<div className="narrow skel" style={{ height: 320 }} />}>
          <VerifyFlow />
        </Suspense>
      </main>
    </SiteShell>
  );
}
