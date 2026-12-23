import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, FilterTabs, PriorityTag, Sla, TablePager, Who } from '@/features/admin/ui';
import { shiftTime } from '@/features/admin/shift-time';
import {
  FLAGGED_HOURS,
  formatLeft,
  greetingFor,
  ID_CHECK_HOURS,
  LISTING_HOURS,
} from '@/lib/admin-rules';
import { pageHref, pageOf } from '@/lib/paging';
import {
  getOldest,
  getQueueCounts,
  getStaffNames,
  getStaffViewer,
  powersOf,
} from '@/server/services/admin/core';
import {
  getDutyBoard,
  getPlatformNumbers,
  type WeekNumbers,
} from '@/server/services/admin/overview';
import { reportsThisWeek } from '@/server/services/admin/reports';
import { getWork, WORK_TABS } from '@/server/services/admin/work';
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

/** In the order of the table; the last one is a length of time. */
const NUMBERS = [
  'joined',
  'verified',
  'stays',
  'reports',
  'incidents',
  'firstAnswer',
] as const satisfies ReadonlyArray<keyof WeekNumbers>;

/** My work: everything that waits for her, closest deadline first, and how the week looks. */
async function AdminOverviewContent({ searchParams }: PageProps<'/admin'>) {
  await connection();
  const now = new Date();
  const t = await getTranslations('admin');
  const tc = await getTranslations('messages.categories');
  const { staff } = await getStaffViewer();
  const can = await powersOf(staff);
  const { show, page: asked } = await searchParams;
  const tab = WORK_TABS.find((key) => key === show) ?? 'todo';
  const staffName = await getStaffNames();
  const [counts, oldest, { tabs, onDuty }, week, duty, numbers] = await Promise.all([
    getQueueCounts(),
    getOldest(now),
    getWork(staff, now),
    reportsThisWeek(now),
    getDutyBoard(now),
    can('platformNumbers') ? getPlatformNumbers(now) : null,
  ]);
  const page = pageOf(tabs[tab], asked);
  const max = Math.max(1, ...Object.values(week));
  const late = tabs.late.length;
  const shown = (value: number | null, key: keyof WeekNumbers) =>
    key !== 'firstAnswer'
      ? value
      : value === null
        ? t('overview.numbers.noAnswer')
        : t('time.hm', { h: Math.floor(value / 60), m: value % 60 });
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
      {late > 0 && tab !== 'late' && (
        <section className="card lateb" aria-label={t('overview.lateLabel')}>
          <p className="strong">{t('overview.late', { count: late })}</p>
          <Link className="btn btn-danger btn-sm" href="/admin?show=late">
            {t('overview.lateShow')}
          </Link>
        </section>
      )}
      <div className="kpis">
        {can('reports') && (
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
        )}
        {can('idChecks') && (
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
        )}
        {can('listings') && (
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
        )}
        {can('readChat') ? (
          <div className="kpi">
            <span className="lbl">{t('overview.flagged')}</span>
            <b>{counts.flagged}</b>
            <span className="muted">
              {oldest.flagged !== null
                ? t('overview.oldest', { h: oldest.flagged, of: FLAGGED_HOURS })
                : t('overview.none')}
            </span>
            <Link className="btn btn-sm btn-ghost" href="/admin/flagged">
              {t('open')}
            </Link>
          </div>
        ) : can('posts') ? (
          <div className="kpi">
            <span className="lbl">{t('overview.posts')}</span>
            <b>{counts.events + counts.plans}</b>
            <span className="muted">{t('overview.postsHint')}</span>
            <Link className="btn btn-sm btn-ghost" href="/admin/posts">
              {t('open')}
            </Link>
          </div>
        ) : null}
      </div>

      <FilterTabs
        label={t('work.tabsLabel')}
        tabs={WORK_TABS.map((key) => ({
          href: key === 'todo' ? '/admin' : `/admin?show=${key}`,
          label: t(`work.tab.${key}`, { count: tabs[key].length }),
          on: key === tab,
        }))}
      />
      <section className="card" aria-labelledby="work-title">
        <h2 className="t2" id="work-title">
          {t(`work.title.${tab}`)}
        </h2>
        {page.total === 0 ? (
          <p className="muted">{t(`work.empty.${tab}`)}</p>
        ) : (
          <>
            <p className="hint">{t('work.order')}</p>
            <table className="tbl" aria-labelledby="work-title">
              <thead>
                <tr>
                  <th scope="col">{t('work.col.what')}</th>
                  <th scope="col">{t('work.col.about')}</th>
                  <th scope="col">{t('work.col.left')}</th>
                  <th scope="col">{t('work.col.owner')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('open')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((item) => {
                  const kind = t(`work.kind.${item.kind}`);
                  const about = item.count
                    ? t('work.flagged', { count: item.count })
                    : item.title || t('reports.general');
                  return (
                    <tr key={`${item.kind}-${item.id}`}>
                      <td data-l={t('work.col.what')}>
                        <div className="row" style={{ gap: 8 }}>
                          <b>{kind}</b>
                          {item.urgent && <PriorityTag priority="urgent" />}
                        </div>
                      </td>
                      <td data-l={t('work.col.about')}>
                        <Who
                          name={about}
                          sub={
                            item.reference && item.category
                              ? `${item.reference} · ${tc(item.category)}`
                              : undefined
                          }
                        />
                      </td>
                      <td data-l={t('work.col.left')}>
                        {item.left ? (
                          <Sla left={item.left} />
                        ) : (
                          <span className="muted">{t('work.noDeadline')}</span>
                        )}
                      </td>
                      <td data-l={t('work.col.owner')}>
                        {item.kind !== 'report' ? (
                          <span className="muted">–</span>
                        ) : !item.owner ? (
                          <span className="muted">{t('work.nobody')}</span>
                        ) : item.owner === staff.id ? (
                          t('work.you')
                        ) : onDuty.has(item.owner) ? (
                          staffName(item.owner)
                        ) : (
                          t('work.offDuty', { name: staffName(item.owner) })
                        )}
                      </td>
                      <td className="act">
                        <Link
                          className={item.urgent ? 'btn btn-sm btn-teal' : 'btn btn-sm btn-line'}
                          href={item.href}
                          aria-label={t('work.open', {
                            what: kind,
                            about: item.reference ?? about,
                          })}
                        >
                          {t('open')}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePager
              name={t(`work.title.${tab}`)}
              page={page}
              href={(n) => pageHref('/admin', { show: tab }, n)}
            />
          </>
        )}
      </section>

      <div className="g2" style={{ gap: 24, alignItems: 'start' }}>
        <div className="col">
          {can('reports') && (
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
          )}
          <section className="card" aria-labelledby="duty-title">
            <h2 className="t2" id="duty-title">
              {t('overview.duty.title')}
            </h2>
            {duty.onDuty.length === 0 ? (
              <p>{t('overview.duty.nobody')}</p>
            ) : (
              <ul className="checks">
                {duty.onDuty.map((p) => (
                  <li key={p.id}>
                    <span>
                      {p.name} · {t(`roles.${p.role}`)}
                    </span>
                    {t('overview.duty.until', { time: shiftTime(p.until, now) })}
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">
              {duty.next
                ? t('overview.duty.next', {
                    name: duty.next.name,
                    time: shiftTime(duty.next.at, now),
                  })
                : t('overview.duty.noNext')}
            </p>
          </section>
        </div>
        {numbers && (
          <section className="card" aria-labelledby="platform-title">
            <h2 className="t2" id="platform-title">
              {t('overview.platform')}
            </h2>
            <table className="cmp" aria-labelledby="platform-title">
              <thead>
                <tr>
                  <td />
                  <th scope="col">{t('overview.thisWeek')}</th>
                  <th scope="col">{t('overview.lastWeek')}</th>
                </tr>
              </thead>
              <tbody>
                {NUMBERS.map((key) => (
                  <tr key={key}>
                    <th scope="row">{t(`overview.numbers.${key}`)}</th>
                    <td>{shown(numbers.thisWeek[key], key)}</td>
                    <td>{shown(numbers.lastWeek[key], key)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>{t('overview.liveNow', { count: numbers.liveListings })}</p>
            <p className="hint">{t('overview.weeks')}</p>
            <p className="hint">{t('overview.sample')}</p>
          </section>
        )}
      </div>
    </>
  );
}

export default function AdminOverview(props: PageProps<'/admin'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminOverviewContent {...props} />
    </Suspense>
  );
}
