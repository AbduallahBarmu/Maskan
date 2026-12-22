import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getMemberNames, getStaffNames } from '@/server/services/admin/core';
import type { StaffRequest } from '@/types/admin';
import { AnswerForm } from './RequestForms';

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));

/** Where an admin does what was asked: the usual hold or ban page, filled in. */
function approveHref(q: StaffRequest) {
  const about = new URLSearchParams();
  if (q.reportId) about.set('case', q.reportId);
  if (q.reason) about.set('reason', q.reason);
  if (q.kind === 'longHold') about.set('length', 'days30');
  return `/admin/users/${q.memberId}/${q.kind === 'ban' ? 'ban' : 'hold'}?${about}`;
}

/**
 * Requests from moderators and their answers. `canAnswer` for admins; a moderator reads
 * the state and the answer on the case and on the member's record.
 */
export async function RequestList({
  requests,
  canAnswer,
}: {
  requests: StaffRequest[];
  canAnswer: boolean;
}) {
  const t = await getTranslations('admin');
  const [staffName, memberName] = await Promise.all([
    getStaffNames(),
    getMemberNames(requests.flatMap((q) => (q.memberId ? [q.memberId] : []))),
  ]);
  return (
    <ul className="col" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
      {requests.map((q) => {
        const name = q.memberId ? memberName(q.memberId) : t('reports.general');
        const waiting = q.status === 'waiting';
        return (
          <li key={q.id} className="col-s">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{t(`requests.what.${q.kind}`, { name })}</b>
              <span className={waiting ? 'tag tag-amber' : 'tag tag-grey'}>
                {t(`requests.status.${q.status}`)}
              </span>
            </div>
            <span className="muted">
              {t('requests.by', { name: staffName(q.by), when: day(q.at) })}
              {q.reason &&
                ` · ${
                  q.kind === 'ban'
                    ? t(`ban.reasons.${q.reason as 'man'}`)
                    : t(`hold.reasons.${q.reason as 'report'}`)
                }`}
            </span>
            <blockquote className="note" style={{ margin: 0 }}>
              <span>“{q.note}”</span>
            </blockquote>
            {!waiting && (
              <p className="hint">
                {t('requests.answeredBy', {
                  name: staffName(q.answeredBy),
                  when: q.answeredAt ? day(q.answeredAt) : '',
                })}
                {q.answer && ` “${q.answer}”`}
              </p>
            )}
            {canAnswer && waiting && (
              <>
                <div className="row">
                  {q.kind !== 'case' && q.memberId && (
                    <Link className="btn btn-sm btn-teal" href={approveHref(q)}>
                      {t(`requests.approve.${q.kind}`)}
                    </Link>
                  )}
                  {q.reportId && (
                    <Link className="btn btn-sm btn-line" href={`/admin/reports/${q.reportId}`}>
                      {t('requests.openCase')}
                    </Link>
                  )}
                  {q.memberId && (
                    <Link className="btn btn-sm btn-ghost" href={`/admin/users/${q.memberId}`}>
                      {t('case.openUser')}
                    </Link>
                  )}
                </div>
                <AnswerForm id={q.id} kind={q.kind} />
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
