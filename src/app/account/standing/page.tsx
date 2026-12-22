import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Badge } from '@/components/Badge';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { noticeDay } from '@/features/account/Notices';
import { AppealForm } from '@/features/safety/AppealForm';
import { routes } from '@/lib/routes';
import { getAppeal, getHoldDetails, standingOf } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('report.standing');
  return { title: t('onHold.title') };
}

/** Her account on hold or closed: what it means, and her one appeal. */
async function Standing() {
  const member = await getCurrentMember();
  const standing = standingOf(member);
  const t = await getTranslations('report.standing');
  const [appeal, hold] = await Promise.all([
    getAppeal(member.id),
    standing === 'onHold' ? getHoldDetails(member.id) : null,
  ]);
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t(`${standing}.title`)}</h1>
          <section className="card">
            {standing !== 'active' && (
              <span>
                <Badge>{t(`${standing}.badge`)}</Badge>
              </span>
            )}
            {hold?.message && (
              <p>
                <span className="strong">{t('fromMaskan')}</span> {hold.message}
              </p>
            )}
            <p>{t(`${standing}.body`)}</p>
            {hold && <p>{hold.until ? t('until', { date: noticeDay(hold.until) }) : t('noEnd')}</p>}
          </section>
          {standing !== 'active' &&
            (appeal ? (
              <p className="card">{t(appeal.decision === 'keep' ? 'appealKept' : 'appealSent')}</p>
            ) : (
              <AppealForm />
            ))}
          {standing !== 'active' && (
            <p>
              <Link className="link" href={routes.accountPrivacy}>
                {t('export')}
              </Link>
            </p>
          )}
        </div>
      </main>
    </SiteShell>
  );
}

export default function StandingPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <Standing />
    </Suspense>
  );
}
