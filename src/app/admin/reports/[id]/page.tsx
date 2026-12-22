import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { DecidePanel, OwnerPanel, ReadChatButton } from '@/features/admin/CaseForms';
import { LetterForm } from '@/features/admin/LetterForms';
import { LetterList } from '@/features/admin/LetterList';
import { AskAdminForm } from '@/features/admin/RequestForms';
import { RequestList } from '@/features/admin/RequestList';
import { AdminHead, DoneNote, PriorityTag, Sla } from '@/features/admin/ui';
import { postHref } from '@/server/services/admin/posts';
import { getStaffList, getStaffNames, requireStaff } from '@/server/services/admin/core';
import { getOnDuty } from '@/server/services/admin/ownership';
import { findReport, getCase } from '@/server/services/admin/reports';
import { getCaseLetters } from '@/server/services/admin/letters';
import { getRequests } from '@/server/services/admin/requests';

export async function generateMetadata({
  params,
}: PageProps<'/admin/reports/[id]'>): Promise<Metadata> {
  const { id } = await params;
  return { title: (await findReport(id))?.reference ?? 'Report' };
}

const time = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));

/**
 * One report: what was reported, the account, what happened so far, and the decision.
 * The reporter's name is never shown to the reported account.
 */
async function AdminCaseContent({ params, searchParams }: PageProps<'/admin/reports/[id]'>) {
  await connection();
  const now = new Date();
  const { id } = await params;
  const { done } = await searchParams;
  const { staff, can } = await requireStaff('reports');
  const view = await getCase(id, now, staff);
  if (!view) notFound();
  const t = await getTranslations('admin');
  const tc = await getTranslations('messages.categories');
  const [staffList, staffName, onDuty] = await Promise.all([
    getStaffList(),
    getStaffNames(),
    getOnDuty(now),
  ]);
  const { report, subject } = view;
  const [requests, letters] = await Promise.all([
    getRequests({ reportId: report.id }),
    getCaseLetters(report.id),
  ]);
  const canAnswer = can('answerRequests');
  const closed = report.status === 'resolved' || report.status === 'dismissed';
  const doneKey = typeof done === 'string' && t.has(`case.done.${done}` as never) ? done : null;

  const target = report.target;
  const postLink =
    target.kind === 'plan'
      ? postHref('plan', target.planId)
      : target.kind === 'event'
        ? postHref('event', target.eventId)
        : target.kind === 'review'
          ? `/admin/reviews/${target.reviewId}`
          : null;

  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <Link className="link" href="/admin/reports">
          {t('case.back')}
        </Link>
      </div>
      <AdminHead
        eyebrow={t('case.eyebrow', {
          ref: report.reference,
          priority: t(`priority.${view.priority}`),
        })}
        title={tc(report.category)}
      >
        <div className="row" style={{ gap: 8 }}>
          <PriorityTag priority={view.priority} />
          {closed ? (
            <span className="tag tag-grey">{t(`reports.status.${report.status}`)}</span>
          ) : (
            view.left && <Sla left={view.left} />
          )}
        </div>
      </AdminHead>
      {doneKey && <DoneNote>{t(`case.done.${doneKey}` as 'case.done.held')}</DoneNote>}
      <div className="case">
        <div className="col">
          <section className="card" aria-labelledby="reported-title">
            <h2 className="t2" id="reported-title">
              {t('case.whatReported')}
            </h2>
            <dl className="dl">
              <dt>{t('case.case')}</dt>
              <dd>{t('case.received', { ref: report.reference, when: time(report.createdAt) })}</dd>
              <dt>{t('case.category')}</dt>
              <dd>
                <span className={report.urgent ? 'tag tag-red' : 'tag tag-grey'}>
                  {tc(report.category)}
                </span>
              </dd>
              <dt>{t('case.reportedBy')}</dt>
              <dd>{t('case.reporter', { name: view.reporterName })}</dd>
              <dt>{t('case.where')}</dt>
              <dd>
                {t(`reports.kind.${view.about.kind}`)}
                {view.about.label ? ` · ${view.about.label}` : ''}
                {view.about.detail ? ` · ${view.about.detail}` : ''}
                {postLink && can(target.kind === 'review' ? 'reviews' : 'posts') && (
                  <>
                    {' · '}
                    <Link className="link" href={postLink}>
                      {t(target.kind === 'review' ? 'case.openReview' : 'case.openPost')}
                    </Link>
                  </>
                )}
              </dd>
            </dl>
            {view.quote && (
              <blockquote className="note" style={{ margin: 0 }}>
                <span>“{view.quote}”</span>
              </blockquote>
            )}
            {report.details && (
              <div className="col-s" style={{ gap: 4 }}>
                <span className="lbl">{t('case.theirWords')}</span>
                <p>{report.details}</p>
              </div>
            )}
            {report.pictures && report.pictures.length > 0 && (
              <div className="col-s" style={{ gap: 4 }}>
                <span className="lbl">{t('case.pictures', { count: report.pictures.length })}</span>
                <div className="row">
                  {report.pictures.map((key, n) =>
                    key.startsWith('report-pictures/') ? (
                      <a
                        key={key}
                        href={`/api/reports/${report.id}/pictures/${n}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- private, staff only */}
                        <img
                          src={`/api/reports/${report.id}/pictures/${n}`}
                          alt={t('case.pictureAlt', { n: n + 1 })}
                          width={120}
                          height={120}
                          style={{ objectFit: 'cover', borderRadius: 8 }}
                        />
                      </a>
                    ) : null,
                  )}
                </div>
              </div>
            )}
            {view.threadId && can('readChat') && (
              <div className="row">
                <ReadChatButton threadId={view.threadId} caseId={report.id} />
              </div>
            )}
          </section>

          {subject && (
            <section className="card" aria-labelledby="account-title">
              <h2 className="t2" id="account-title">
                {t('case.account')}
              </h2>
              <div className="li">
                <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
                  <Avatar name={subject.member.firstName} />
                  <div className="col-s" style={{ gap: 0 }}>
                    <span className="strong nm">{subject.member.firstName}</span>
                    <span className="muted">
                      {t('case.joined', {
                        date: subject.member.memberSince,
                        check: t(`case.idCheck.${subject.idCheck}`),
                      })}
                    </span>
                  </div>
                </div>
                {subject.otherReports > 0 && (
                  <span className="tag tag-red">
                    {t('case.otherReports', { count: subject.otherReports })}
                  </span>
                )}
                {subject.member.standing === 'onHold' && (
                  <span className="tag tag-amber">{t('standing.onHold')}</span>
                )}
                {subject.member.standing === 'banned' && (
                  <span className="tag tag-red">{t('standing.banned')}</span>
                )}
              </div>
              <ul className="checks">
                <li>
                  <span>{t('case.messagesSent')}</span>
                  {t('case.messagesTo', {
                    count: subject.messagesSent,
                    women: subject.womenMessaged,
                  })}
                </li>
                <li>
                  <span>{t('case.idCheckLabel')}</span>
                  {t(`case.idCheck.${subject.idCheck}`)}
                </li>
                <li>
                  <span>{t('case.stays')}</span>
                  {subject.stays}
                </li>
              </ul>
              {can('members') && (
                <div className="row">
                  <Link className="btn btn-line" href={`/admin/users/${subject.member.id}`}>
                    {t('case.openUser')}
                  </Link>
                </div>
              )}
            </section>
          )}

          <section className="card" aria-labelledby="chain-title">
            <h2 className="t2" id="chain-title">
              {t('case.chain')}
            </h2>
            <ol className="tl">
              {view.history.map((e, i) => (
                <li key={i}>
                  <time dateTime={e.at}>{time(e.at)}</time>
                  <b>
                    {t(`chain.${e.kind}`, {
                      name: staffName(e.by),
                      detail: e.kind === 'assigned' ? staffName(e.detail) : (e.detail ?? ''),
                    })}
                  </b>
                  {t.has(`chainNote.${e.kind}` as never) && (
                    <span className="muted">
                      {t(`chainNote.${e.kind}` as 'chainNote.paused', { detail: e.detail ?? '' })}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="col">
          <OwnerPanel
            id={report.id}
            owner={
              view.assignee
                ? {
                    id: view.assignee,
                    name: staffName(view.assignee),
                    onDuty: onDuty.has(view.assignee),
                  }
                : undefined
            }
            meId={staff.id}
            admin={can('stepIn')}
            canReassign={view.canReassign}
            closed={closed}
            colleagues={staffList
              .filter((s) => s.id !== staff.id && s.id !== view.assignee)
              .map((s) => ({ id: s.id, name: s.name, onDuty: onDuty.has(s.id) }))}
          />
          {!view.locked && (
            <section className="card" aria-labelledby="decide-title">
              <h2 className="t2" id="decide-title">
                {t('case.decide')}
              </h2>
              <DecidePanel
                id={report.id}
                status={report.status}
                incident={view.incident}
                canRemoveMessage={report.target.kind === 'message' && !closed}
                hasAccount={
                  !!subject && subject.member.standing !== 'banned' && !subject.member.deletedAt
                }
                canHold={can('hold')}
                canWarn={can('contact')}
                canBan={can('ban')}
                closed={closed}
              />
            </section>
          )}
          {((!view.locked && can('contact')) || letters.length > 0) && (
            <section className="card" aria-labelledby="letter-title">
              <h2 className="t2" id="letter-title">
                {t('letters.title')}
              </h2>
              {letters.length > 0 && <LetterList letters={letters} staffName={staffName} />}
              {!view.locked && can('contact') && (
                <LetterForm
                  caseId={report.id}
                  to={[
                    { value: 'reporter', name: view.reporterName },
                    ...(subject && !subject.member.deletedAt
                      ? [{ value: 'account' as const, name: subject.member.firstName }]
                      : []),
                  ]}
                />
              )}
            </section>
          )}
          {(requests.length > 0 || (!canAnswer && !closed)) && (
            <section className="card" aria-labelledby="requests-title">
              <h2 className="t2" id="requests-title">
                {t('requests.onCase')}
              </h2>
              <RequestList requests={requests} canAnswer={canAnswer} />
              {!canAnswer &&
                !closed &&
                !requests.some((q) => q.kind === 'case' && q.status === 'waiting') && (
                  <AskAdminForm kind="case" caseId={report.id} />
                )}
            </section>
          )}
          {view.reporterContacts > 0 && (
            <section className="card" aria-labelledby="share-title">
              <h2 className="t2" id="share-title">
                {t('case.tripShare')}
              </h2>
              <p>
                {view.reporterSharing
                  ? t('case.sharing', { name: view.reporterName, count: view.reporterContacts })
                  : t('case.hasContacts', {
                      name: view.reporterName,
                      count: view.reporterContacts,
                    })}
              </p>
              <div className="note">
                <span>{t('case.cannotAlert')}</span>
              </div>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

export default function AdminCase(props: PageProps<'/admin/reports/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminCaseContent {...props} />
    </Suspense>
  );
}
