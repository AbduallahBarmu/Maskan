import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteShell } from '@/components/SiteShell';
import { FlowStep } from '@/features/account/FlowStep';
import { ProfileForm } from '@/features/account/ProfileForm';
import { SIGN_UP_STEPS } from '@/features/account/SignUpFlow';
import { today } from '@/server/clock';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('joinProfile') };
}

async function JoinProfilePageContent() {
  const t = await getTranslations('profileSetup');
  // TODO(Phase 2): the account just created. Until then, the sample member's name.
  const member = await getCurrentMember();
  const todayIso = (await today()).toISOString().slice(0, 10);
  return (
    <SiteShell>
      <main className="wrap main tight">
        <FlowStep title={t('title')} step={{ current: SIGN_UP_STEPS, total: SIGN_UP_STEPS }}>
          <ProfileForm
            mode="setup"
            todayIso={todayIso}
            initial={{
              displayName: member.firstName,
              bio: '',
              birthDate: null,
              city: '',
              languages: [],
            }}
          />
        </FlowStep>
      </main>
    </SiteShell>
  );
}

/** Reads who is signed in, so the page renders inside Suspense. */
export default function JoinProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JoinProfilePageContent />
    </Suspense>
  );
}
