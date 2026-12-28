import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteShell } from '@/components/SiteShell';
import { ForgotPasswordFlow } from '@/features/account/ForgotPasswordFlow';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('forgotPassword') };
}

export default function ForgotPasswordPage() {
  return (
    <SiteShell variant="visitor" activeTab="signIn">
      <main className="wrap main tight">
        <ForgotPasswordFlow />
      </main>
    </SiteShell>
  );
}
