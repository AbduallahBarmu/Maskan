import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, PriorityTag, Sla, Who } from '@/features/admin/ui';
import {
  formatLeft,
  greetingFor,
  ID_CHECK_HOURS,
  LISTING_HOURS,
  staffCan,
} from '@/lib/admin-rules';
import { getOldest, getQueueCounts, getStaffViewer } from '@/server/services/admin/core';
import { getPlatformNumbers } from '@/server/services/admin/overview';
import { getReportRows, reportsThisWeek } from '@/server/services/admin/reports';
import type { ReportCategory } from '@/types/report';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin');
  return { title: t('overview.metadata') };
}

const categories: ReportCategory[] = [
  'safety',
  'suspectedMan',
  'harassment',
  'fraud',
  'spam',
  'rules',
  'other',
];

/** The safety desk's start page: what needs a person now, and how the week looks. */
async function AdminOverviewContent() {
  await connection();
  const now = new Date();
  const t = await getTranslations('admin');
  const tc = await getTranslations('messages.categories');
  const { staff } = await getStaffViewer();
  const [counts, oldest, urgent, week, numbers] = await Promise.all([
    getQueueCounts(),
    getOldest(now),
    getReportRows('urgent', staff.id, now),
    reportsThisWeek(now),
    staffCan(staff.role, 'platformNumbers') ? getPlatformNumbers(now) : null,
  ]);
  const max = Math.max(1, ...Object.values(week));
  const date = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Istanbul',
  }).format(now);
  const left = oldest.urgent ? formatLeft(oldest.urgent.minutes) : null;
  const firstName = staff.name.split(' ')[0];

  return (
    <>
      <AdminHead
        eyebrow={t('overview.eyebrow', { date })}
        title={t(`overview.greeting.${greetingFor(now)}`, { name: firstName })}
      />
      <div className="kpis">
        <div className="kpi urg">
          <span className="lbl">{t('overview.urgent')}</span>
          <b>{counts.urgentReports}</b>
          <span className="muted">
            {oldest.urgent
              ? left
                ? t('overview.urgentOldest', { h: left.h, m: left.m })
                : t('overview.urgentOverdue')
              : t('overview.none')}
          </span>
          <Link className="btn btn-sm btn-ghost" href="/admin/reports?show=urgent">
            {t('open')}
          </Link>
        </div>
        <div className="kpi">
          <span className="lbl">{t('overview.idChecks')}</span>
          <b>{counts.idChecks}</b>
          <span className="muted">
            {oldest.idCheck !== null
              ? t('overview.oldest', { h: oldest.idCheck, of: ID_CHECK_HOURS })
              : t('overview.none')}
          </span>
          <Link className="btn btn-sm btn-ghost" href="/admin/verifications">
            {t('open')}
          </Link>
        </div>
        <div className="kpi">
          <span className="lbl">{t('overview.listings')}</span>
          <b>{counts.listings}</b>
          <span className="muted">
            {oldest.listing !== null
              ? t('overview.oldest', { h: oldest.listing, of: LISTING_HOURS })
              : t('overview.none')}
          </span>
          <Link className="btn btn-sm btn-ghost" href="/admin/listings">
            {t('open')}
          </Link>
        </div>
        {staffCan(staff.role, 'readChat') ? (
          <div className="kpi">
            <span className="lbl">{t('overview.flagged')}</span>
            <b>{counts.flagged}</b>
            <span className="muted">
              {t('overview.flaggedToday', { count: oldest.flaggedToday })}
            </span>
            <Link className="btn btn-sm btn-ghost" href="/admin/content">
              {t('open')}
            </Link>
          </div>
        ) : (
          <div className="kpi">
            <span className="lbl">{t('overview.posts')}</span>
            <b>{counts.events + counts.plans}</b>
            <span className="muted">{t('overview.postsHint')}</span>
            <Link className="btn btn-sm btn-ghost" href="/admin/content">
              {t('open')}
            </Link>
          </div>
        )}
      </div>

      <section className="card" aria-labelledby="urgent-title">
        <h2 className="t2" id="urgent-title">
          {t('overview.answerWithin')}
        </h2>
        {urgent.length === 0 ? (
          <p className="muted">{t('reports.emptyUrgent')}</p>
        ) : (
          <table className="tbl" aria-labelledby="urgent-title">
            <thead>
              <tr>
                <th scope="col">{t('reports.col.priority')}</th>
                <th scope="col">{t('reports.col.case')}</th>
                <th scope="col">{t('reports.col.category')}</th>
                <th scope="col">{t('reports.col.about')}</th>
                <th scope="col">{t('reports.col.left')}</th>
                <th scope="col">
                  <span className="sr-only">{t('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {urgent.map((row) => (
                <tr key={row.report.id}>
                  <td data-l={t('reports.col.priority')}>
                    <PriorityTag priority={row.priority} />
                  </td>
                  <td data-l={t('reports.col.case')}>
                    <b>{row.report.reference}</b>
                  </td>
                  <td data-l={t('reports.col.category')}>{tc(row.report.category)}</td>
                  <td data-l={t('reports.col.about')}>
                    <Who
                      name={row.about.label || t('reports.general')}
                      sub={t(`reports.kind.${row.about.kind}`)}
                    />
                  </td>
                  <td data-l={t('reports.col.left')}>{row.left && <Sla left={row.left} />}</td>
                  <td className="act">
                    <Link
                      className="btn btn-sm btn-teal"
                      href={`/admin/reports/${row.report.id}`}
                      aria-label={t('reports.openCase', { ref: row.report.reference })}
                    >
                      {t('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="g2" style={{ gap: 24, alignItems: 'start' }}>
        <section className="card" aria-labelledby="week-title">
          <h2 className="t2" id="week-title">
            {t('overview.week')}
          </h2>
          <ul className="bars">
            {categories.map((c) => (
              <li key={c} className="bar">
                <span>{tc(c)}</span>
                <i
                  className={c === 'safety' || c === 'suspectedMan' ? 'r' : undefined}
                  style={{ width: `${(week[c] / max) * 100}%`, minWidth: week[c] ? 12 : 0 }}
                  aria-hidden="true"
                />
                <span>{week[c]}</span>
              </li>
            ))}
          </ul>
          <p className="hint">{t('overview.weekHint')}</p>
        </section>
        {numbers && (
          <section className="card" aria-labelledby="platform-title">
            <h2 className="t2" id="platform-title">
              {t('overview.platform')}
            </h2>
            <dl className="dl">
              <dt>{t('overview.numbers.verified')}</dt>
              <dd>{numbers.verifiedThisWeek}</dd>
              <dt>{t('overview.numbers.live')}</dt>
              <dd>{numbers.liveListings}</dd>
              <dt>{t('overview.numbers.stays')}</dt>
              <dd>{numbers.staysThisWeek}</dd>
              <dt>{t('overview.numbers.incidents')}</dt>
              <dd>{numbers.incidentsThisWeek}</dd>
              <dt>{t('overview.numbers.firstAnswer')}</dt>
              <dd>
                {numbers.firstAnswerMinutes === null
                  ? t('overview.numbers.noAnswer')
                  : t('time.hm', {
                      h: Math.floor(numbers.firstAnswerMinutes / 60),
                      m: numbers.firstAnswerMinutes % 60,
                    })}
              </dd>
            </dl>
            <p className="hint">{t('overview.sample')}</p>
          </section>
        )}
      </div>
    </>
  );
}

export default function AdminOverview() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminOverviewContent />
    </Suspense>
  );
}
