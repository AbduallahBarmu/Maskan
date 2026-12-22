import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { AppealForm } from '@/features/admin/AppealForm';
import { Who } from '@/features/admin/ui';
import { getAppeals, type AppealView } from '@/server/services/admin/appeals';
import type { StaffMember } from '@/types/admin';
import type { AppealAbout } from '@/types/report';
import { getStaffNames } from '@/server/services/admin/core';

/** Appeals, answered within 7 days by someone other than the person who decided. */
export async function Appeals({ staff }: { staff: StaffMember }) {
  const t = await getTranslations('admin');
  const rows = await getAppeals(staff, new Date());
  const staffName = await getStaffNames();
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));

  const originalText = (
    about: AppealAbout,
    original: AppealView['original'],
    takenDown: boolean,
  ) => {
    if (about !== 'banned' && about !== 'onHold') {
      const key =
        about === 'review'
          ? 'originalRemoved'
          : takenDown
            ? 'originalTakenDown'
            : 'originalRejected';
      return original
        ? t(`appeals.${key}`, {
            what: t(`appeals.what.${about}`),
            reason: original.reason,
            name: staffName(original.by),
          })
        : t(`appeals.what.${about}`);
    }
    if (!original) return t(`standing.${about}`);
    return t('appeals.originalBy', {
      what: t(`standing.${about}`),
      reason:
        about === 'banned'
          ? t(`ban.reasons.${original.reason as 'man'}`)
          : t(`hold.reasons.${original.reason as 'report'}`),
      name: staffName(original.by),
    });
  };

  return (
    <>
      {rows.length === 0 && (
        <section className="card">
          <p className="muted">{t('appeals.empty')}</p>
        </section>
      )}
      {rows.map(({ appeal, name, original, subject, evidence, blocked, takenDown }) => (
        <section key={appeal.id} className="card" aria-label={t('appeals.from', { name })}>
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
            <dd>{originalText(appeal.about, original, takenDown)}</dd>
            {subject && (
              <>
                <dt>{t(`appeals.what.${appeal.about as 'listing'}`)}</dt>
                <dd>
                  <Link className="link" href={subject.href}>
                    {subject.title}
                  </Link>
                </dd>
              </>
            )}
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
            <AppealForm appealId={appeal.id} about={appeal.about} />
          )}
        </section>
      ))}
      <p className="hint">{t('appeals.rule')}</p>
    </>
  );
}
