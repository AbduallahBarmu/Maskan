import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SiteShell } from '@/components/SiteShell';
import { ProfileForm } from '@/features/account/ProfileForm';
import { today } from '@/server/clock';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return { title: t('accountProfile') };
}

async function EditProfilePageContent() {
  const t = await getTranslations('account.edit');
  const member = await getCurrentMember();
  const todayIso = (await today()).toISOString().slice(0, 10);
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>
          <ProfileForm
            mode="edit"
            todayIso={todayIso}
            initial={{
              displayName: member.firstName,
              photo: member.photo,
              bio: member.bio,
              birthDate: member.birthDate,
              city: member.city,
              homeCity: member.homeCity,
              languages: member.languages,
              prayerFoodNeeds: member.prayerFoodNeeds,
              wearsHijab: member.wearsHijab ?? false,
            }}
          />
        </div>
      </main>
    </SiteShell>
  );
}

/** Reads who is signed in, so the page renders inside Suspense. */
export default function EditProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <EditProfilePageContent />
    </Suspense>
  );
}
