import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead } from '@/features/admin/ui';
import { getFlagged } from '@/server/services/admin/content';
import { requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.flagged');
  return { title: t('title') };
}

/** Messages the scan flagged, for admins. Opening a chat is a second, logged step. */
async function FlaggedContent() {
  await connection();
  const { staff } = await requireStaff('readChat');
  const t = await getTranslations('admin.flagged');
  const ta = await getTranslations('admin');
  const items = await getFlagged(staff.role);
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));
  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <section className="card" aria-label={t('title')}>
        {items.length === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('col.chat')}</th>
                <th scope="col">{t('col.why')}</th>
                <th scope="col">{t('col.score')}</th>
                <th scope="col">{t('col.when')}</th>
                <th scope="col">
                  <span className="sr-only">{ta('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td data-l={t('col.chat')}>
                    <b>{item.chat}</b>
                  </td>
                  <td data-l={t('col.why')}>
                    {item.why.map((w, i) => (
                      <span key={w}>
                        {i > 0 && ', '}
                        {t.has(`why.${w}` as never) ? (
                          t(`why.${w}` as 'why.threat')
                        ) : (
                          <mark>{w}</mark>
                        )}
                      </span>
                    ))}
                  </td>
                  <td data-l={t('col.score')}>{item.score.toFixed(2)}</td>
                  <td data-l={t('col.when')}>{when(item.at)}</td>
                  <td className="act">
                    <Link
                      className="btn btn-sm btn-line"
                      href={`/admin/flagged/chat/${item.threadId}?message=${item.id}`}
                      aria-label={t('openChat', { names: item.chat })}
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

export default function Flagged() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <FlaggedContent />
    </Suspense>
  );
}
