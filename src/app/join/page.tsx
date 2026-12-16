import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteShell } from '@/components/SiteShell';
import { SignUpFlow } from '@/features/account/SignUpFlow';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('signUp') };
}

export default function JoinPage() {
  return (
    <SiteShell variant="visitor">
      <main className="wrap main tight">
        <SignUpFlow />
      </main>
    </SiteShell>
  );
}
