import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Badge } from '@/components/Badge';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getMyReport } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('report');
  return { title: t('myReports') };
}

async function MyReport({ params }: PageProps<'/account/reports/[id]'>) {
  const { id } = await params;
  const member = await getCurrentMember();
  const view = await getMyReport(member.id, id);
  if (!view) notFound();
  const { report, target } = view;
  const t = await getTranslations('report');
  const tc = await getTranslations('messages.categories');
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">
            {report.reference} · {tc(report.category)}
          </h1>
          <section className="card">
            <span>
              <Badge tone={report.status === 'resolved' ? 'on' : 'default'}>
                {t(`status.${report.status}`)}
              </Badge>
              {report.urgent && <span className="strong"> · {t('urgent')}</span>}
            </span>
            <p>
              {report.outcome ? t(`outcome.${report.outcome}`) : t(`statusBody.${report.status}`)}
            </p>
            {target?.label && <p className="muted">{t('about', { label: target.label })}</p>}
            <p className="meta">
              {t('sentOn', { date: formatDayMonth(report.createdAt.slice(0, 10)) })}
            </p>
            {report.details && (
              <>
                <span className="lbl">{t('detailsLabel')}</span>
                <p>{report.details}</p>
              </>
            )}
          </section>
          <Link className="link" href={routes.myReports}>
            {t('myReports')}
          </Link>
        </div>
      </main>
    </SiteShell>
  );
}

export default function MyReportPage(props: PageProps<'/account/reports/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <MyReport {...props} />
    </Suspense>
  );
}
