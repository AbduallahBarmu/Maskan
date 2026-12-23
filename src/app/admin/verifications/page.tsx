import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { pageHref, pageOf } from '@/lib/paging';
import { requireStaff } from '@/server/services/admin/core';
import { AdminHead, DoneNote, FilterTabs, Sla, TablePager, Who } from '@/features/admin/ui';
import { getIdCheck, getIdChecks, type IdFilter } from '@/server/services/admin/verifications';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.verifications');
  return { title: t('title') };
}

const filters: IdFilter[] = ['waiting', 'approved', 'rejected'];

/** Only ID checks the system could not decide come to a person, oldest first. */
async function VerificationsContent({ searchParams }: PageProps<'/admin/verifications'>) {
  await connection();
  await requireStaff('idChecks');
  const now = new Date();
  const t = await getTranslations('admin');
  const { show, done, id, page: asked } = await searchParams;
  const filter: IdFilter = filters.includes(show as IdFilter) ? (show as IdFilter) : 'waiting';
  const page = pageOf(await getIdChecks(filter, now), asked);
  const decided = typeof id === 'string' ? await getIdCheck(id, now) : null;
  const doneKey =
    typeof done === 'string' && t.has(`verifications.done.${done}` as never) ? done : null;

  return (
    <>
      <AdminHead eyebrow={t('verifications.eyebrow')} title={t('verifications.title')} />
      {doneKey && decided && (
        <DoneNote>
          {t(`verifications.done.${doneKey}` as 'verifications.done.approve', {
            name: decided.member.firstName,
          })}
        </DoneNote>
      )}
      <FilterTabs
        label={t('verifications.filterLabel')}
        tabs={filters.map((f) => ({
          href: f === 'waiting' ? '/admin/verifications' : `/admin/verifications?show=${f}`,
          label: t(`verifications.filter.${f}`),
          on: f === filter,
        }))}
      />
      <section className="card" aria-label={t(`verifications.filter.${filter}`)}>
        {page.total === 0 ? (
          <p className="muted">{t('verifications.empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('verifications.col.woman')}</th>
                <th scope="col">{t('verifications.col.why')}</th>
                <th scope="col">
                  {filter === 'waiting'
                    ? t('verifications.col.left')
                    : t('verifications.col.decided')}
                </th>
                <th scope="col">
                  <span className="sr-only">{t('verifications.review')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map(({ check, member, left, reported }) => (
                <tr key={check.id}>
                  <td data-l={t('verifications.col.woman')}>
                    <Who
                      name={member.firstName}
                      sub={
                        check.country && check.document
                          ? t('verifications.from', {
                              country: check.country,
                              document: t(`verifications.document.${check.document}`),
                            })
                          : t('verifications.byHand')
                      }
                    />
                  </td>
                  <td data-l={t('verifications.col.why')}>
                    {t(`verifications.why.${check.reason}`, { score: check.faceMatch ?? 0 })}
                    {check.appeal && (
                      <span className="tag tag-amber" style={{ marginInlineStart: 8 }}>
                        {t('verifications.appealed')}
                      </span>
                    )}
                    {check.rejections > 0 && (
                      <span className="tag tag-amber" style={{ marginInlineStart: 8 }}>
                        {t('verifications.secondTry')}
                      </span>
                    )}
                    {reported && (
                      <span className="tag tag-red" style={{ marginInlineStart: 8 }}>
                        {t('verifications.reported')}
                      </span>
                    )}
                  </td>
                  <td
                    data-l={
                      filter === 'waiting'
                        ? t('verifications.col.left')
                        : t('verifications.col.decided')
                    }
                  >
                    {filter === 'waiting' ? (
                      <Sla left={left} />
                    ) : (
                      <span className="tag tag-grey">
                        {t(`verifications.status.${check.status}`)}
                      </span>
                    )}
                  </td>
                  <td className="act">
                    <Link
                      className={
                        filter === 'waiting' ? 'btn btn-sm btn-teal' : 'btn btn-sm btn-line'
                      }
                      href={`/admin/verifications/${check.id}`}
                      aria-label={t('verifications.reviewName', { name: member.firstName })}
                    >
                      {filter === 'waiting' ? t('verifications.review') : t('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page.total > 0 && (
          <TablePager
            name={t('verifications.title')}
            page={page}
            href={(n) => pageHref('/admin/verifications', { show: filter }, n)}
          />
        )}
        <p className="hint">{t('verifications.note')}</p>
      </section>
    </>
  );
}

export default function Verifications(props: PageProps<'/admin/verifications'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <VerificationsContent {...props} />
    </Suspense>
  );
}
