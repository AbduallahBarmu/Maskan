import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AppealForm } from '@/features/admin/AppealForm';
import { AdminHead, Who } from '@/features/admin/ui';
import { getAppeals } from '@/server/services/admin/appeals';
import { getStaffViewer, staffName } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.appeals');
  return { title: t('title') };
}

/** Appeals, answered within 7 days by someone other than the person who decided. */
async function AdminAppealsContent() {
  await connection();
  const t = await getTranslations('admin');
  const { staff } = await getStaffViewer();
  const rows = await getAppeals(staff);
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('appeals.eyebrow')} title={t('appeals.title')} />
      {rows.length === 0 && (
        <section className="card">
          <p className="muted">{t('appeals.empty')}</p>
        </section>
      )}
      {rows.map(({ appeal, name, original, evidence, blocked }) => (
        <section
          key={appeal.memberId + appeal.at}
          className="card"
          aria-label={t('appeals.from', { name })}
        >
          <div className="li">
            <Who name={name} sub={t('appeals.sent', { date: day(appeal.at) })} />
            <span className={appeal.decision ? 'tag tag-grey' : 'tag tag-amber'}>
              {appeal.decision ? t(`appeals.decided.${appeal.decision}`) : t('appeals.waiting')}
            </span>
          </div>
          <blockquote className="note" style={{ margin: 0 }}>
            <span>“{appeal.text}”</span>
          </blockquote>
          <dl className="dl">
            <dt>{t('appeals.original')}</dt>
            <dd>
              {original
                ? t('appeals.originalBy', {
                    what: t(`standing.${appeal.about}`),
                    reason:
                      appeal.about === 'banned'
                        ? t(`ban.reasons.${original.reason as 'man'}`)
                        : t(`hold.reasons.${original.reason as 'report'}`),
                    name: staffName(original.by),
                  })
                : t(`standing.${appeal.about}`)}
            </dd>
            <dt>{t('appeals.evidence')}</dt>
            <dd>
              <Link className="link" href={`/admin/users/${appeal.memberId}`}>
                {t('appeals.reports', { count: evidence })}
              </Link>
            </dd>
          </dl>
          {appeal.decision ? (
            <p className="hint">
              {t('appeals.decidedBy', {
                name: staffName(appeal.decidedBy),
                date: day(appeal.decidedAt!),
              })}
            </p>
          ) : blocked ? (
            <p className="hint">{t(`appeals.blocked.${blocked}`)}</p>
          ) : (
            <AppealForm memberId={appeal.memberId} about={appeal.about} />
          )}
        </section>
      ))}
      <p className="hint">{t('appeals.rule')}</p>
    </>
  );
}

export default function AdminAppeals() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminAppealsContent />
    </Suspense>
  );
}
