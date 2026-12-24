import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, FilterTabs, leftText, Sla, TablePager } from '@/features/admin/ui';
import { Icon } from '@/components/Icon';
import { shiftTime } from '@/features/admin/shift-time';
import { greetingFor, type TimeLeft } from '@/lib/admin-rules';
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
import { getWork, groupOf, WORK_GROUPS, WORK_TABS } from '@/server/services/admin/work';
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
  const sent = categories.filter((c) => week[c] > 0);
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
  const firstName = staff.name.split(' ')[0];
  const note = async (left: TimeLeft | null) => {
    if (!left) return t('overview.none');
    const time = await leftText(left);
    return left.minutes > 0 ? t('overview.left', { time }) : time;
  };
  const posts = counts.events + counts.plans;
  const stats = [
    can('reports') && {
      key: 'urgent' as const,
      count: counts.urgentReports,
      left: oldest.urgent,
      note: await note(oldest.urgent),
      href: '/admin/reports?show=urgent',
    },
    can('idChecks') && {
      key: 'idChecks' as const,
      count: counts.idChecks,
      left: oldest.idCheck,
      note: await note(oldest.idCheck),
      href: '/admin/verifications',
    },
    can('listings') && {
      key: 'listings' as const,
      count: counts.listings,
      left: oldest.listing,
      note: await note(oldest.listing),
      href: '/admin/listings',
    },
    can('readChat')
      ? {
          key: 'flagged' as const,
          count: counts.flagged,
          left: oldest.flagged,
          note: await note(oldest.flagged),
          href: '/admin/flagged',
        }
      : can('posts') && {
          key: 'posts' as const,
          count: posts,
          left: null,
          note: t(posts > 0 ? 'overview.postsHint' : 'overview.none'),
          href: '/admin/posts',
        },
  ].filter((stat) => stat !== false);

  return (
    <>
      <AdminHead
        eyebrow={t('overview.eyebrow', { date })}
        title={t(`overview.greeting.${greetingFor(now)}`, { name: firstName })}
      />
      {stats.length > 0 && (
        <nav className="stats" aria-label={t('overview.queues')}>
          {stats.map((stat) => (
            <Link
              key={stat.key}
              href={stat.href}
              className={stat.left && stat.left.minutes <= 0 ? 'stat late' : 'stat'}
            >
              <span>{t(`overview.${stat.key}`)}</span>
              <b>{stat.count}</b>
              <small>{stat.note}</small>
            </Link>
          ))}
        </nav>
      )}

      <div className="desk">
        <section className="card work" aria-labelledby="work-title">
          <div className="work-head">
            <h2 className="t2" id="work-title">
              {t(`work.title.${tab}`)}
            </h2>
            <FilterTabs
              label={t('work.tabsLabel')}
              tabs={WORK_TABS.map((key) => ({
                href: key === 'todo' ? '/admin' : `/admin?show=${key}`,
                label: t(`work.tab.${key}`, { count: tabs[key].length }),
                on: key === tab,
              }))}
            />
          </div>
          {page.total === 0 ? (
            <p className="muted">{t(`work.empty.${tab}`)}</p>
          ) : (
            <>
              <table className="tbl" aria-labelledby="work-title">
                <thead className="sr-only">
                  <tr>
                    <th scope="col">{t('work.col.what')}</th>
                    <th scope="col">{t('work.col.left')}</th>
                    <th scope="col">{t('work.col.owner')}</th>
                    <th scope="col">{t('open')}</th>
                  </tr>
                </thead>
                {WORK_GROUPS.map((group) => {
                  const rows = page.rows.filter((item) => groupOf(item) === group);
                  if (rows.length === 0) return null;
                  // Of the whole list, not only the rows on this page.
                  const count = tabs[tab].filter((item) => groupOf(item) === group).length;
                  return (
                    <tbody key={group}>
                      <tr className={`grp ${group}`}>
                        <th scope="rowgroup" colSpan={4}>
                          {t(`work.group.${group}`, { count })}
                        </th>
                      </tr>
                      {rows.map((item) => {
                        const kind = t(`work.kind.${item.kind}`);
                        const about = item.count
                          ? t('work.flagged', { count: item.count })
                          : item.title || t('reports.general');
                        return (
                          <tr key={`${item.kind}-${item.id}`} className="go">
                            <td>
                              <div className="what">
                                <b>{item.category ? tc(item.category) : kind}</b>
                                <span>
                                  {item.reference
                                    ? t('work.reportOf', { about, reference: item.reference })
                                    : about}
                                </span>
                              </div>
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
                                href={item.href}
                                aria-label={t('work.open', {
                                  what: kind,
                                  about: item.reference ?? about,
                                })}
                              >
                                <Icon name="chevron" size={18} />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  );
                })}
              </table>
              <TablePager
                name={t(`work.title.${tab}`)}
                page={page}
                href={(n) => pageHref('/admin', { show: tab }, n)}
              />
            </>
          )}
        </section>

        <aside>
          {can('reports') && (
            <section className="card night" aria-labelledby="week-title">
              <h2 className="t2" id="week-title">
                {t('overview.week')}
              </h2>
              {sent.length === 0 ? (
                <p>{t('overview.weekNone')}</p>
              ) : (
                <>
                  <ul className="bars">
                    {sent.map((c) => (
                      <li key={c} className="bar">
                        <span>{tc(c)}</span>
                        <span>{week[c]}</span>
                        <i
                          className={c === 'safety' || c === 'suspectedMan' ? 'r' : undefined}
                          style={{ width: `${(week[c] / max) * 100}%` }}
                          aria-hidden="true"
                        />
                      </li>
                    ))}
                  </ul>
                  <p className="hint">{t('overview.weekHint')}</p>
                </>
              )}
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
        </aside>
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
