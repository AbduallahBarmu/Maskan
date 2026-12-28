import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteShell } from '@/components/SiteShell';
import { SignInFlow } from '@/features/account/SignInFlow';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('signIn') };
}

export default function SignInPage() {
  return (
    <SiteShell variant="visitor" activeTab="signIn">
      <main className="wrap main tight">
        <SignInFlow />
      </main>
    </SiteShell>
  );
}
