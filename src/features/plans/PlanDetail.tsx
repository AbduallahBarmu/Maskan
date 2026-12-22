import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { formatDayMonth } from '@/lib/listings';
import { isArchived } from '@/lib/plan-rules';
import { routes } from '@/lib/routes';
import { isoDay } from '@/lib/stay-rules';
import { getPlan, posterFacts } from '@/server/services/plans';
import { getMemberViewer } from '@/server/services/session';
import { SignInPrompt } from '@/components/SignInPrompt';
import { VerifyFirst } from '@/components/VerifyFirst';
import { canRequestToBook } from '@/lib/booking-rules';
import { AnswerRequest, AskToJoin, CancelPlan, LeavePlan, MemberControls } from './PlanActions';
import { TripShareCard } from '@/features/safety/TripShareCard';
import { DecisionAppeal } from '@/features/safety/DecisionAppeal';
import { getDecisionAppeal } from '@/server/services/reports';
import { WriteReviewsLink } from '@/features/reviews/WriteReviewsLink';

export async function PlanDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const viewer = await getMemberViewer();
  const viewerId = viewer?.id ?? '';
  const view = await getPlan(viewerId, id, now);
  if (!view) notFound();
  const t = await getTranslations('plans');
  const tc = await getTranslations('common');
  const { plan, poster, state } = view;
  const facts = posterFacts(view.posterStats, t);
  const name = poster.firstName;
  const dates = tc('dateRange', {
    from: formatDayMonth(plan.startDate),
    to: formatDayMonth(plan.endDate),
  });
  const requests = view.members.filter((m) => m.status === 'requested');
  const companions = view.members.filter((m) => m.status === 'accepted');
  const ended = !!plan.cancelled || isArchived(plan, isoDay(now));
  const rejected = plan.state === 'rejected' && !ended;
  const reviewing = plan.state === 'underReview' && !ended;
  const managing = view.canManage && !ended && !rejected;
  // Her own plan once it ended shows the same as everyone sees.
  const shown = state === 'own' && ended ? (plan.cancelled ? 'cancelled' : 'archived') : state;

  let answer: React.ReactNode;
  // Under review or refused: where it stands for the poster, and for the women in it.
  let review: React.ReactNode = null;
  if (rejected && state === 'own') {
    review = (
      <>
        <h2 className="t2">
          {t(view.takenDown ? 'detail.takenDownTitle' : 'detail.rejectedTitle')}
        </h2>
        <p>
          <span className="strong">{t('detail.reasonLabel')}</span> {plan.rejectionReason}
        </p>
        <DecisionAppeal
          appeal={await getDecisionAppeal(viewerId, 'plan', plan.id)}
          kind="plan"
          id={plan.id}
        />
      </>
    );
  } else if (rejected) {
    review = (
      <>
        <h2 className="t2">{t('detail.notGoingAheadTitle')}</h2>
        <p>{t('detail.notGoingAheadBody')}</p>
      </>
    );
  } else if (reviewing && state === 'own') {
    review = (
      <>
        <h2 className="t2">{t('detail.reviewTitle')}</h2>
        <span>
          <span className="tag tag-gold">{t('detail.reviewTag')}</span>
        </span>
        <p>{t(view.taken > 0 ? 'detail.reviewAgainBody' : 'detail.reviewBody')}</p>
      </>
    );
  }
  switch (shown) {
    case 'open':
      answer = !viewer ? (
        <SignInPrompt title={t('signInTitle')} next={routes.plan(plan.id)} />
      ) : canRequestToBook(viewer) ? (
        <AskToJoin planId={plan.id} poster={name} />
      ) : (
        <VerifyFirst
          title={t('gateTitle')}
          body={t('gateBody')}
          action={t('verify')}
          next={routes.plan(plan.id)}
        />
      );
      break;
    case 'requested':
      answer = (
        <>
          <p className="strong">{t('detail.sentTitle')}</p>
          <span>
            <span className="tag tag-gold">{t('detail.sentTag')}</span>
          </span>
          <p>{t('detail.sentBody', { name })}</p>
        </>
      );
      break;
    case 'expired':
      answer = (
        <>
          <h2 className="t2">{t('detail.expiredTitle')}</h2>
          <p>{t('detail.expiredBody', { name })}</p>
          <AskToJoin planId={plan.id} poster={name} again />
        </>
      );
      break;
    case 'declined':
      answer = (
        <>
          <h2 className="t2">{t('detail.declinedTitle')}</h2>
          <p>{t('detail.declinedBody', { name })}</p>
          <div>
            <Link className="btn btn-teal" href={routes.plans}>
              {t('detail.seeOthers')}
            </Link>
          </div>
        </>
      );
      break;
    case 'full':
      answer = (
        <>
          <h2 className="t2">{t('detail.fullTitle')}</h2>
          <p>{t('detail.fullBody')}</p>
          <div>
            <Link
              className="btn btn-teal"
              href={`${routes.plans}?to=${encodeURIComponent(plan.route.at(-1)!)}`}
            >
              {t('detail.similar')}
            </Link>
          </div>
        </>
      );
      break;
    case 'accepted':
      answer = (
        <>
          <p className="strong">{t('detail.acceptedTitle')}</p>
          <div className="row">
            {view.threadId && (
              <Link className="btn btn-teal" href={routes.thread(view.threadId)}>
                {t('detail.openChat')}
              </Link>
            )}
            <LeavePlan planId={plan.id} />
          </div>
        </>
      );
      break;
    case 'cancelled':
      answer = (
        <>
          <h2 className="t2">{t('detail.cancelledTitle')}</h2>
          <p>{t('detail.cancelledBody', { name })}</p>
          <div>
            <Link className="btn btn-teal" href={routes.plans}>
              {t('detail.seeOthers')}
            </Link>
          </div>
        </>
      );
      break;
    case 'archived':
      answer = (
        <>
          <h2 className="t2">{t('detail.archivedTitle')}</h2>
          <span>
            <span className="tag">
              {t('detail.archivedTag', { date: formatDayMonth(plan.endDate) })}
            </span>
          </span>
          <p>{t('detail.archivedBody')}</p>
          <WriteReviewsLink memberId={viewerId} kind="plan" subjectId={plan.id} now={now} />
          <div>
            <Link className="btn btn-line" href={routes.plans}>
              {t('detail.backToPlans')}
            </Link>
          </div>
        </>
      );
      break;
    case 'own':
      answer = null;
      break;
  }

  return (
    <div className="col-l">
      <Link className="quiet link" href={routes.plans}>
        <Icon name="arrowLeft" size={16} />
        {t('detail.back')}
      </Link>
      <div className="split">
        <div className="col">
          <span className="cap">{t('detail.datesCities', { dates })}</span>
          <h1 className="d2">{plan.route.join(' → ')}</h1>
          <section className="card">
            <div className="li">
              <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
                <Avatar name={name} photo={poster.photo} verified />
                <div className="col-s" style={{ gap: 0 }}>
                  <span className="strong">{name}</span>
                  <span className="muted">
                    {t('detail.posterLine', {
                      age: tc(`ageRange.${poster.ageRange}`),
                      languages: poster.languages.join(', '),
                    })}
                  </span>
                </div>
              </div>
              <VerifiedBadge
                label={tc('verified')}
                detail={
                  poster.checkedOn
                    ? tc('checked', { date: formatDayMonth(poster.checkedOn) })
                    : undefined
                }
              />
            </div>
            {facts.length > 0 && <p className="small">{facts.join(' · ')}</p>}
            <div>
              <Link className="btn btn-line btn-sm" href={routes.member(poster.id)}>
                {t('detail.viewProfile')}
              </Link>
            </div>
          </section>
          <section className="card">
            <h2 className="t2">{t('detail.thePlan')}</h2>
            <p>
              {plan.description ||
                t('detail.purposeBy', {
                  purpose: t(`purposes.${plan.purpose}`),
                  transport: plan.transport,
                })}
            </p>
            <ul className="facts" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
              {plan.companions && (
                <li className="fact">
                  <i>
                    <Icon name="users" size={18} />
                  </i>
                  <span>{t('companions')}</span>
                </li>
              )}
              {plan.meetups && (
                <li className="fact">
                  <i>
                    <Icon name="map" size={18} />
                  </i>
                  <span>{t('meetups')}</span>
                </li>
              )}
              <li className="fact">
                <i>
                  <Icon name="lock" size={18} />
                </i>
                <span>{t('detail.citiesOnly')}</span>
              </li>
            </ul>
          </section>
          <Link className="quiet link" href={routes.report({ kind: 'plan', id: plan.id })}>
            {t('detail.reportPlan')}
          </Link>
        </div>

        <aside className="col">
          <section className="card">
            <span className="strong">
              {t('detail.places', { taken: view.taken, places: plan.places })}
            </span>
            {review}
            {!(rejected && state !== 'own') && answer}
          </section>

          {managing && (
            <section className="card" aria-labelledby="group-title">
              <h2 className="t2" id="group-title">
                {t('manage.title')}
              </h2>
              <h3 className="lbl">{t('manage.requests')}</h3>
              {requests.length === 0 && <p className="muted">{t('manage.noRequests')}</p>}
              {reviewing && requests.length > 0 && <p className="hint">{t('manage.reviewing')}</p>}
              {view.taken >= plan.places && requests.length > 0 && (
                <p className="hint">{t('manage.full')}</p>
              )}
              {requests.map((r) => (
                <div key={r.memberId} className="li">
                  <div className="row" style={{ flex: 1, minWidth: 180, flexWrap: 'nowrap' }}>
                    <Avatar name={r.profile.firstName} photo={r.profile.photo} verified />
                    <div className="col-s" style={{ gap: 0 }}>
                      <span className="strong">{r.profile.firstName}</span>
                      <span className="muted">{r.message ? `“${r.message}”` : ''}</span>
                    </div>
                  </div>
                  {r.expired ? (
                    <span className="tag">{t('manage.closed')}</span>
                  ) : (
                    <AnswerRequest
                      planId={plan.id}
                      memberId={r.memberId}
                      name={r.profile.firstName}
                      canAccept={!reviewing}
                    />
                  )}
                </div>
              ))}
              <h3 className="lbl">{t('manage.companions')}</h3>
              {companions.length === 0 && <p className="muted">{t('manage.noCompanions')}</p>}
              {companions.map((c) => (
                <div key={c.memberId} className="li">
                  <div className="row" style={{ flex: 1, minWidth: 180, flexWrap: 'nowrap' }}>
                    <Avatar name={c.profile.firstName} photo={c.profile.photo} verified />
                    <div className="col-s" style={{ gap: 0 }}>
                      <span className="strong">{c.profile.firstName}</span>
                      <span className="muted">
                        {c.role === 'cohost' ? t('manage.cohost') : t('manage.member')}
                      </span>
                    </div>
                  </div>
                  {c.memberId !== viewerId && (
                    <MemberControls
                      planId={plan.id}
                      memberId={c.memberId}
                      name={c.profile.firstName}
                      cohost={c.role === 'cohost'}
                      isPoster={plan.posterId === viewerId}
                    />
                  )}
                </div>
              ))}
              <div className="row">
                {view.threadId && (
                  <Link className="btn btn-line" href={routes.thread(view.threadId)}>
                    {t('manage.groupChat')}
                  </Link>
                )}
                {plan.posterId === viewerId && (
                  <Link className="btn btn-line" href={routes.editPlan(plan.id)}>
                    {t('detail.edit')}
                  </Link>
                )}
                {plan.posterId === viewerId && <CancelPlan planId={plan.id} />}
              </div>
            </section>
          )}
          {viewer && !ended && (
            <TripShareCard memberId={viewer.id} kind="plan" subjectId={plan.id} now={now} />
          )}
        </aside>
      </div>
    </div>
  );
}
