import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { LiftHoldForm } from '@/features/admin/AccountForms';
import { LetterForm } from '@/features/admin/LetterForms';
import { LetterList } from '@/features/admin/LetterList';
import { RequestList } from '@/features/admin/RequestList';
import { AdminHead, DoneNote } from '@/features/admin/ui';
import { DeleteMember, NoteForm, SignOutAll, TierForm } from '@/features/admin/UserForms';
import { banOf, holdOf } from '@/server/services/admin/accounts';
import { getStaffNames, requireStaff, madeByAdmin } from '@/server/services/admin/core';
import { getLettersTo } from '@/server/services/admin/letters';
import { getListingsOf } from '@/server/services/admin/listings';
import { getRequests } from '@/server/services/admin/requests';
import { getReviewsBy } from '@/server/services/admin/reviews';
import { openRecord } from '@/server/services/admin/users';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.user');
  return { title: t('metadata') };
}

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));

/** A member's record: details (masked), verification, activity, notes and account actions. */
async function UserRecordPageContent({ params, searchParams }: PageProps<'/admin/users/[id]'>) {
  await connection();
  const { id } = await params;
  const { done } = await searchParams;
  const { staff, can } = await requireStaff('members');
  const staffName = await getStaffNames();
  const record = await openRecord(staff, id, staffName, new Date());
  if (!record) notFound();
  const t = await getTranslations('admin');
  const { member, status } = record;
  const name = member.firstName;
  const [hold, ban, letters] = await Promise.all([holdOf(id), banOf(id), getLettersTo(id)]);
  const isAdmin = can('liftAdminHold');
  const canLift = isAdmin || !hold || !(await madeByAdmin(hold.by));
  const [requests, reviews, listings] = await Promise.all([
    getRequests({ memberId: id }),
    getReviewsBy(staff, id, new Date()),
    getListingsOf(staff, id),
  ]);
  const doneKey = typeof done === 'string' && t.has(`user.done.${done}` as never) ? done : null;

  return (
    <>
      <Link className="link" href="/admin/users">
        {t('user.back')}
      </Link>
      <AdminHead eyebrow={t('user.eyebrow', { date: day(member.memberSince) })} title={name}>
        <span
          className={
            status === 'banned'
              ? 'tag tag-red'
              : status === 'onHold'
                ? 'tag tag-amber'
                : status === 'pending'
                  ? 'tag tag-grey'
                  : 'tag tag-teal'
          }
        >
          {t(`standing.${status}`)}
        </span>
      </AdminHead>
      {doneKey && <DoneNote>{t(`user.done.${doneKey}` as 'user.done.held', { name })}</DoneNote>}
      <div className="case">
        <div className="col">
          <section className="card" aria-labelledby="details-title">
            <h2 className="t2" id="details-title">
              {t('user.details')}
            </h2>
            <dl className="dl">
              <dt>{t('user.contact')}</dt>
              <dd>{record.contact}</dd>
              <dt>{t('user.city')}</dt>
              <dd>{member.city}</dd>
              <dt>{t('user.roles')}</dt>
              <dd>{member.roles.map((r) => t(`memberRoles.${r as 'traveler'}`)).join(', ')}</dd>
              <dt>{t('user.stays')}</dt>
              <dd>{member.completedStays}</dd>
            </dl>
          </section>
          <section className="card" aria-labelledby="verif-title">
            <h2 className="t2" id="verif-title">
              {t('user.verification')}
            </h2>
            <dl className="dl">
              <dt>{t('user.tier')}</dt>
              <dd>{t(`tier.${member.tier}`)}</dd>
              <dt>{t('user.idCheck')}</dt>
              <dd>
                {t(`user.verificationStatus.${member.verification}`)}
                {member.checkedOn && ` · ${day(member.checkedOn)}`}
              </dd>
            </dl>
            {can('tier') && (
              <TierForm
                memberId={id}
                tier={member.tier}
                verified={member.verification === 'verified'}
              />
            )}
            {record.idCheckId && can('idChecks') && (
              <Link className="btn btn-line" href={`/admin/verifications/${record.idCheckId}`}>
                {t('user.openIdCheck')}
              </Link>
            )}
          </section>
          {(hold || ban) && (
            <section className="card" aria-labelledby="standing-title">
              <h2 className="t2" id="standing-title">
                {t(ban ? 'user.banTitle' : 'user.holdTitle')}
              </h2>
              <dl className="dl">
                <dt>{t('user.by')}</dt>
                <dd>{staffName((ban ?? hold)!.by)}</dd>
                <dt>{t('user.when')}</dt>
                <dd>{day((ban ?? hold)!.at)}</dd>
                <dt>{t('user.reason')}</dt>
                <dd>
                  {ban
                    ? t(`ban.reasons.${ban.reason as 'man'}`)
                    : t(`hold.reasons.${hold!.reason as 'report'}`)}
                </dd>
                {(ban ?? hold)!.caseRef && (
                  <>
                    <dt>{t('user.case')}</dt>
                    <dd>{(ban ?? hold)!.caseRef}</dd>
                  </>
                )}
                {hold?.until && (
                  <>
                    <dt>{t('user.until')}</dt>
                    <dd>{day(hold.until)}</dd>
                  </>
                )}
              </dl>
            </section>
          )}
          <section className="card" aria-labelledby="activity-title">
            <h2 className="t2" id="activity-title">
              {t('user.activity')}
            </h2>
            <ol className="tl">
              {record.activity.map((a, i) => (
                <li key={i}>
                  <time dateTime={a.at}>{day(a.at)}</time>
                  <b>{t(`user.act.${a.kind}`, { detail: a.detail ?? '' })}</b>
                </li>
              ))}
            </ol>
          </section>
          {listings.length > 0 && (
            <section className="card" aria-labelledby="listings-title">
              <h2 className="t2" id="listings-title">
                {t('user.listings')}
              </h2>
              {listings.map((l) => (
                <div key={l.id} className="li">
                  <Link
                    className="link"
                    style={{ flex: 1, minWidth: 180 }}
                    href={`/admin/listings/${l.id}`}
                  >
                    {l.draft.title || t('listing.untitled')}
                  </Link>
                  <span className={l.state === 'live' ? 'tag tag-teal' : 'tag tag-grey'}>
                    {t(`listing.state.${l.state}`)}
                  </span>
                </div>
              ))}
            </section>
          )}
          <section className="card" aria-labelledby="reviews-title">
            <h2 className="t2" id="reviews-title">
              {t('reviews.by')}
            </h2>
            {reviews.length === 0 && <p className="hint">{t('reviews.none')}</p>}
            {reviews.map(({ review, aboutName, status: shown, reports }) => (
              <div key={review.id} className="li">
                <div className="col-s" style={{ gap: 4, flex: 1, minWidth: 180 }}>
                  {can('reviews') ? (
                    <Link
                      className="link"
                      href={`/admin/reviews/${review.id}`}
                      aria-label={t('reviews.open', { name: aboutName })}
                    >
                      {t('reviews.title', { name: aboutName })}
                    </Link>
                  ) : (
                    <b>{t('reviews.title', { name: aboutName })}</b>
                  )}
                  <span className="muted">{t('reviews.of5', { rating: review.rating })}</span>
                </div>
                {reports.length > 0 && (
                  <span className="tag tag-red">
                    {t('reviews.reports', { count: reports.length })}
                  </span>
                )}
                {shown !== 'published' && (
                  <span className="tag tag-grey">{t(`reviews.status.${shown}`)}</span>
                )}
              </div>
            ))}
          </section>
          <section className="card" aria-labelledby="told-title">
            <h2 className="t2" id="told-title">
              {t('letters.told')}
            </h2>
            {letters.length === 0 ? (
              <p className="hint">{t('letters.none')}</p>
            ) : (
              <LetterList letters={letters.map((notice) => ({ notice }))} staffName={staffName} />
            )}
          </section>
          <section className="card" aria-labelledby="notes-title">
            <h2 className="t2" id="notes-title">
              {t('user.notes')}
            </h2>
            <p className="hint">{t('user.notesHint')}</p>
            {record.notes.length > 0 && (
              <ul className="col-s" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {record.notes.map((n, i) => (
                  <li key={i} className="note">
                    <span>
                      {n.text}
                      <br />
                      <small className="muted">
                        {t('user.noteBy', { name: n.byName, date: day(n.at) })}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <NoteForm memberId={id} />
          </section>
        </div>
        <aside className="col">
          <section className="card" aria-labelledby="actions-title">
            <h2 className="t2" id="actions-title">
              {t('user.actions')}
            </h2>
            {member.standing === 'onHold' &&
              can('hold') &&
              (canLift ? (
                <LiftHoldForm memberId={id} />
              ) : (
                <p className="hint">{t('user.adminHold')}</p>
              ))}
            <div className="col-s" style={{ gap: 10 }}>
              {member.standing !== 'banned' && can('hold') && (
                <Link className="btn btn-teal btn-full" href={`/admin/users/${id}/hold`}>
                  {t(
                    member.standing !== 'onHold'
                      ? 'case.hold'
                      : isAdmin
                        ? 'user.changeHold'
                        : 'requests.ask.longHold',
                  )}
                </Link>
              )}
              {member.standing !== 'banned' && (
                <Link className="btn btn-danger btn-full" href={`/admin/users/${id}/ban`}>
                  {t(can('ban') ? 'case.ban' : 'case.askBan')}
                </Link>
              )}
            </div>
            {can('hold') && <SignOutAll memberId={id} />}
          </section>
          {!member.deletedAt && can('contact') && (
            <section className="card" aria-labelledby="letter-title">
              <h2 className="t2" id="letter-title">
                {t('letters.title')}
              </h2>
              <LetterForm memberId={id} />
            </section>
          )}
          {requests.length > 0 && (
            <section className="card" aria-labelledby="requests-title">
              <h2 className="t2" id="requests-title">
                {t('requests.onCase')}
              </h2>
              <RequestList requests={requests} canAnswer={can('answerRequests')} />
            </section>
          )}
          <section className="card" aria-labelledby="data-title">
            <h2 className="t2" id="data-title">
              {t('user.data')}
            </h2>
            <p className="hint">{t('user.dataHint')}</p>
            <p>{t('user.exportHow')}</p>
            {can('deleteAccount') ? (
              <DeleteMember memberId={id} name={name} />
            ) : (
              <p className="hint">{t('user.deleteSupervisor')}</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

export default function UserRecordPage(props: PageProps<'/admin/users/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <UserRecordPageContent {...props} />
    </Suspense>
  );
}
