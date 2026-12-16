import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { ContactsManager } from '@/features/safety/ContactsManager';
import { getContacts } from '@/server/services/safety';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('safety.contacts');
  return { title: t('title') };
}

async function Contacts() {
  const member = await getCurrentMember();
  const t = await getTranslations('safety.contacts');
  const contacts = await getContacts(member.id);
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>
          <p>{t('intro')}</p>
          <ContactsManager contacts={contacts} />
        </div>
      </main>
    </SiteShell>
  );
}

export default function ContactsPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <Contacts />
    </Suspense>
  );
}
