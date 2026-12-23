import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { WithdrawForm } from '@/features/admin/AnnouncementForms';
import { NEWS_TONES, newsLastDay, newsTime } from '@/features/admin/news-time';
import { AdminHead, DoneNote } from '@/features/admin/ui';
import { getAnnouncement } from '@/server/services/admin/announcements';
import { getStaffNames, requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.news');
  return { title: t('heading') };
}

/** One announcement: its words, who it is for, how many read it, and taking it back. */
async function AnnouncementContent({
  params,
  searchParams,
}: PageProps<'/admin/announcements/[id]'>) {
  await connection();
  const { staff } = await requireStaff('announce');
  const { id } = await params;
  const { done } = await searchParams;
  const found = await getAnnouncement(staff, id, new Date());
  if (!found) notFound();
  const { announcement: a, state, people, read } = found;
  const t = await getTranslations('admin.news');
  const staffName = await getStaffNames();
  return (
    <>
      <AdminHead eyebrow={t('heading')} title={a.title}>
        <span className={NEWS_TONES[state]}>{t(`state.${state}`)}</span>
      </AdminHead>
      {done === 'added' && state !== 'withdrawn' && (
        <DoneNote>
          {state === 'scheduled'
            ? t('added.scheduled', { when: newsTime(a.startsAt) })
            : t('added.live')}
        </DoneNote>
      )}
      <div className="case">
        <section className="card" aria-label={t('body')}>
          <p className="acc-words">{a.body}</p>
        </section>
        <aside>
          <section className="card" aria-labelledby="facts-title">
            <h2 className="t2" id="facts-title">
              {t('facts')}
            </h2>
            <dl className="dl">
              <dt>{t('col.audience')}</dt>
              <dd>{t(`audiences.${a.audience}`)}</dd>
              <dt>{t('important')}</dt>
              <dd>{t(a.important ? 'yes' : 'no')}</dd>
              <dt>{t('col.starts')}</dt>
              <dd>{newsTime(a.startsAt)}</dd>
              <dt>{t('col.ends')}</dt>
              <dd>{a.endsAt ? newsLastDay(a.endsAt) : t('noEnd')}</dd>
              <dt>{t('by')}</dt>
              <dd>{staffName(a.by)}</dd>
              {state !== 'scheduled' && (
                <>
                  <dt>{t('readBy')}</dt>
                  <dd>{t('readCount', { read, people })}</dd>
                </>
              )}
              {a.withdrawnAt && (
                <>
                  <dt>{t('withdrawnBy')}</dt>
                  <dd>
                    {t('withdrawnWhen', {
                      name: staffName(a.withdrawnBy),
                      when: newsTime(a.withdrawnAt),
                    })}
                  </dd>
                </>
              )}
            </dl>
            {(state === 'live' || state === 'scheduled') && <WithdrawForm id={a.id} />}
            <Link className="btn btn-ghost btn-full" href="/admin/announcements">
              {t('back')}
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

export default function AnnouncementPage(props: PageProps<'/admin/announcements/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AnnouncementContent {...props} />
    </Suspense>
  );
}
