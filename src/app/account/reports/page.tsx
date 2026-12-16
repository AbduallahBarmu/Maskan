import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Badge } from '@/components/Badge';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { routes } from '@/lib/routes';
import { getMyReports } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('report');
  return { title: t('myReports') };
}

/** Every report she sent, with where it stands. She never sees who she reported's side. */
async function MyReports() {
  const member = await getCurrentMember();
  const t = await getTranslations('report');
  const tc = await getTranslations('messages.categories');
  const mine = await getMyReports(member.id);
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('myReports')}</h1>
          {mine.length === 0 && <p className="card">{t('myReportsEmpty')}</p>}
          {mine.map(({ report }) => (
            <section key={report.id} className="card li">
              <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 200 }}>
                <span className="strong">
                  {report.reference} · {tc(report.category)}
                </span>
                <span>
                  <Badge tone={report.status === 'resolved' ? 'on' : 'default'}>
                    {t(`status.${report.status}`)}
                  </Badge>
                </span>
              </div>
              <Link
                className="btn btn-line btn-sm"
                href={routes.myReport(report.id)}
                aria-label={`${t('open')} ${report.reference}`}
              >
                {t('open')}
              </Link>
            </section>
          ))}
          <div>
            <Link className="btn btn-line" href={routes.report()}>
              {t('metadata')}
            </Link>
          </div>
        </div>
      </main>
    </SiteShell>
  );
}

export default function MyReportsPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <MyReports />
    </Suspense>
  );
}
