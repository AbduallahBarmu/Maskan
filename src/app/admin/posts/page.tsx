import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, DoneNote, FilterTabs, TablePager } from '@/features/admin/ui';
import { PostStatusTag } from '@/features/admin/PostStatusTag';
import { pageOf, type Page } from '@/lib/paging';
import { getQueueCounts, getStaffNames, requireStaff } from '@/server/services/admin/core';
import { getPosts, postHref, type PostRow, type PostTab } from '@/server/services/admin/posts';
import type { PostKind } from '@/types/admin';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.posts');
  return { title: t('title') };
}

const tabs: PostTab[] = ['waiting', 'live', 'refused'];

const kinds: PostKind[] = ['plan', 'event'];

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

/** One kind's rows under its own heading: trips and events are never mixed. */
async function PostTable({
  kind,
  tab,
  page,
  href,
}: {
  kind: PostKind;
  tab: PostTab;
  page: Page<PostRow>;
  /** The address of another page of this table. */
  href: (page: number) => string;
}) {
  const t = await getTranslations('admin.posts');
  const ta = await getTranslations('admin');
  const staffName = await getStaffNames();
  return (
    <section className="card" aria-labelledby={`posts-${kind}`}>
      <h2 className="t2" id={`posts-${kind}`}>
        {t('tabCount', { label: t(`kinds.${kind}`), count: page.total })}
      </h2>
      {page.total === 0 ? (
        <p className="muted">{t(`empty.${kind}.${tab}`)}</p>
      ) : (
        <table className="tbl" aria-labelledby={`posts-${kind}`}>
          <thead>
            <tr>
              <th scope="col">{t(`kind.${kind}`)}</th>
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
            {page.rows.map((row) => (
              <tr key={row.id}>
                <td data-l={t(`kind.${kind}`)}>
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
      {page.total > 0 && <TablePager name={t(`kinds.${kind}`)} page={page} href={href} />}
    </section>
  );
}

/** Trips and events: new ones to approve, live ones, and what was refused or taken down. */
async function PostsContent({ searchParams }: PageProps<'/admin/posts'>) {
  await connection();
  await requireStaff('posts');
  const t = await getTranslations('admin.posts');
  const { show, done, trips, events } = await searchParams;
  const tab = tabs.find((v) => v === show) ?? 'waiting';
  const [rows, counts] = await Promise.all([getPosts(tab, new Date()), getQueueCounts()]);
  const ofKind = (kind: PostKind) => rows.filter((r) => r.kind === kind);
  const pages = { plan: pageOf(ofKind('plan'), trips), event: pageOf(ofKind('event'), events) };
  // Turning one table's pages leaves the other where it is.
  const address = (at: Record<PostKind, { page: number }>) =>
    `/admin/posts?show=${tab}&trips=${at.plan.page}&events=${at.event.page}`;
  const doneKey = typeof done === 'string' && t.has(`done.${done}` as never) ? done : null;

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
      {kinds.map((kind) => (
        <PostTable
          key={kind}
          kind={kind}
          tab={tab}
          page={pages[kind]}
          href={(n) => address({ ...pages, [kind]: { page: n } })}
        />
      ))}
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
