import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { DeleteAccount } from '@/features/safety/DeleteAccount';
import { routes } from '@/lib/routes';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return { title: t('title') };
}

const seen = ['profile', 'contact', 'id', 'address', 'contacts'] as const;

async function Privacy() {
  const member = await getCurrentMember();
  const t = await getTranslations('privacy');
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>
          <p>{t('lead')}</p>
          <section className="card" aria-labelledby="seen-title">
            <h2 className="t2" id="seen-title">
              {t('seen.title')}
            </h2>
            <ul className="col-s">
              {seen.map((key) => (
                <li key={key}>{t(`seen.items.${key}`)}</li>
              ))}
            </ul>
          </section>
          <section className="card" aria-labelledby="export-title">
            <h2 className="t2" id="export-title">
              {t('export.title')}
            </h2>
            <p>{t('export.body')}</p>
            <div>
              {/* A file download, not a page: a plain link. */}
              <a className="btn btn-line" href={routes.accountPrivacyExport} download>
                {t('export.button')}
              </a>
            </div>
          </section>
          <DeleteAccount hosts={member.roles.includes('host')} />
        </div>
      </main>
    </SiteShell>
  );
}

export default function PrivacyPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <Privacy />
    </Suspense>
  );
}
