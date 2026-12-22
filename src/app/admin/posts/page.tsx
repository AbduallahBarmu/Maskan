import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, DoneNote, FilterTabs } from '@/features/admin/ui';
import { PostStatusTag } from '@/features/admin/PostStatusTag';
import { getQueueCounts, getStaffNames, getStaffViewer } from '@/server/services/admin/core';
import { getPosts, postHref, type PostTab } from '@/server/services/admin/posts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.posts');
  return { title: t('title') };
}

const tabs: PostTab[] = ['waiting', 'live', 'refused'];

/** Trips and events: new ones to approve, live ones, and what was refused or taken down. */
async function PostsContent({ searchParams }: PageProps<'/admin/posts'>) {
  await connection();
  await getStaffViewer();
  const t = await getTranslations('admin.posts');
  const ta = await getTranslations('admin');
  const { show, done } = await searchParams;
  const tab = tabs.find((v) => v === show) ?? 'waiting';
  const [rows, counts, staffName] = await Promise.all([
    getPosts(tab, new Date()),
    getQueueCounts(),
    getStaffNames(),
  ]);
  const doneKey = typeof done === 'string' && t.has(`done.${done}` as never) ? done : null;
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      {doneKey && <DoneNote>{t(`done.${doneKey}` as 'done.eventApproved')}</DoneNote>}
      <FilterTabs
        label={t('tabsLabel')}
        tabs={tabs.map((v) => ({
          href: v === 'waiting' ? '/admin/posts' : `/admin/posts?show=${v}`,
          label:
            v === 'waiting'
              ? t('tabCount', { label: t('tab.waiting'), count: counts.events + counts.plans })
              : t(`tab.${v}`),
          on: v === tab,
        }))}
      />
      <section className="card" aria-label={t(`tab.${tab}`)}>
        {rows.length === 0 ? (
          <p className="muted">{t(`empty.${tab}`)}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('col.type')}</th>
                <th scope="col">{t('col.title')}</th>
                <th scope="col">{t('col.by')}</th>
                <th scope="col">{t('col.when')}</th>
                {tab === 'refused' ? (
                  <>
                    <th scope="col">{t('col.status')}</th>
                    <th scope="col">{t('col.decision')}</th>
                  </>
                ) : (
                  <th scope="col">{t('col.reports')}</th>
                )}
                <th scope="col">
                  <span className="sr-only">{ta('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.kind}-${row.id}`}>
                  <td data-l={t('col.type')}>
                    <span className="tag tag-grey">{t(`kind.${row.kind}`)}</span>
                  </td>
                  <td data-l={t('col.title')}>
                    <b>{row.title}</b>
                  </td>
                  <td data-l={t('col.by')}>{row.ownerName}</td>
                  <td data-l={t('col.when')}>
                    {row.from === row.to ? day(row.from) : `${day(row.from)} – ${day(row.to)}`}
                  </td>
                  {tab === 'refused' ? (
                    <>
                      <td data-l={t('col.status')}>
                        <PostStatusTag status={row.status} />
                      </td>
                      <td data-l={t('col.decision')}>
                        <div>
                          {row.decision && (
                            <>
                              <b>{staffName(row.decision.by)}</b>
                              {row.decision.at && ` · ${day(row.decision.at)}`}
                              {row.decision.reason && (
                                <div className="muted">{row.decision.reason}</div>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </>
                  ) : (
                    <td data-l={t('col.reports')}>
                      {row.reports.length > 0 ? (
                        <span className="tag tag-red">{row.reports.length}</span>
                      ) : (
                        0
                      )}
                    </td>
                  )}
                  <td className="act">
                    <Link
                      className={
                        tab === 'waiting' || row.reports.length > 0
                          ? 'btn btn-sm btn-teal'
                          : 'btn btn-sm btn-line'
                      }
                      href={postHref(row.kind, row.id)}
                      aria-label={t('openTitle', { title: row.title })}
                    >
                      {ta('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

export default function Posts(props: PageProps<'/admin/posts'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <PostsContent {...props} />
    </Suspense>
  );
}
