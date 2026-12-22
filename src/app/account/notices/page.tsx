import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { NoticeList } from '@/features/account/Notices';
import { routes } from '@/lib/routes';
import { getNotices } from '@/server/services/notices';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account.notices');
  return { title: t('title') };
}

/** Everything Maskan told her, newest first. Open to an account on hold or closed too. */
async function Notices() {
  const member = await getCurrentMember();
  const t = await getTranslations('account.notices');
  const notices = await getNotices(member.id);
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>
          <p>{t('intro')}</p>
          <section className="card acc-card" aria-label={t('title')}>
            {notices.length === 0 ? (
              <p className="muted">{t('empty')}</p>
            ) : (
              <NoticeList notices={notices} />
            )}
          </section>
          <Link className="link" href={routes.account}>
            {t('back')}
          </Link>
        </div>
      </main>
    </SiteShell>
  );
}

export default function NoticesPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <Notices />
    </Suspense>
  );
}
