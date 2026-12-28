import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { PushLink } from '@/components/PushButton';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { formatDayMonth } from '@/lib/listings';
import { isArchived } from '@/lib/plan-rules';
import { routes } from '@/lib/routes';
import { isoDay } from '@/lib/stay-rules';
import { getPlan, posterFacts } from '@/server/services/plans';
import { maySeeProfilePhotos } from '@/server/services/profile-photos';
import { getMemberViewer } from '@/server/services/session';
import { SignInPrompt } from '@/components/SignInPrompt';
import { VerifyFirst } from '@/components/VerifyFirst';
import { canRequestToBook } from '@/lib/booking-rules';
import { purposeIcons, transportIcons } from './icons';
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
  // Women who joined see who else is coming; only those who manage it can change the group.
  const inGroup = managing || (state === 'accepted' && !rejected);
  // Her own plan once it ended shows the same as everyone sees.
  const shown = state === 'own' && ended ? (plan.cancelled ? 'cancelled' : 'archived') : state;

  const tripFacts: Array<[IconName, string]> = [
    [transportIcons[plan.transport], t(`transports.${plan.transport}`)],
    [purposeIcons[plan.purpose], t(`purposes.${plan.purpose}`)],
    ...(plan.companions ? [['users', t('companions')] as [IconName, string]] : []),
    ...(plan.meetups ? [['chat', t('meetups')] as [IconName, string]] : []),
    ['lock', t('detail.citiesOnly')],
  ];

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

  const showPhotos = maySeeProfilePhotos(viewer);
  // The women who help her come first.
  const group = [...companions].sort(
    (a, b) => Number(b.role === 'cohost') - Number(a.role === 'cohost'),
  );
  const left = Math.max(0, plan.places - view.taken);

  return (
    <div className="col-l">
      <Link className="quiet link" href={routes.plans}>
        <Icon name="arrowLeft" size={16} />
        {t('detail.back')}
      </Link>

      <div className="tp">
        <div className="tp-main">
          <p className="tp-dates">{dates}</p>
          <h1>
            <span className="sr-only">{plan.route.join(' → ')}</span>
            <span className="tk-route tp-route" aria-hidden="true">
              {plan.route.map((city, i) => (
                <span key={i} className="tk-stop">
                  {city}
                </span>
              ))}
            </span>
          </h1>
          <ul className="tp-facts">
            {tripFacts.map(([icon, text]) => (
              <li key={text}>
                <Icon name={icon} size={20} />
                {text}
              </li>
            ))}
          </ul>
          {plan.description && <p className="tp-text">{plan.description}</p>}
          <div className="tp-poster">
            <Avatar name={name} photo={showPhotos ? poster.photo : undefined} verified />
            <div className="tk-who">
              <span className="strong">{name}</span>
              <span>
                {t('detail.posterLine', {
                  age: tc(`ageRange.${poster.ageRange}`),
                  languages: poster.languages.join(', '),
                })}
              </span>
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </div>
            <VerifiedBadge
              label={tc('verified')}
              detail={
                poster.checkedOn
                  ? tc('checked', { date: formatDayMonth(poster.checkedOn) })
                  : undefined
              }
            />
            <PushLink
              small
              color="brown"
              href={routes.member(poster.id)}
              label={t('detail.viewProfile')}
            />
          </div>
        </div>

        <aside className="tp-stub">
          <div className="tp-places">
            <span className="tk-people" aria-hidden="true">
              {Array.from({ length: plan.places }, (_, i) => (
                <span key={i} className={i < view.taken ? 'on' : undefined}>
                  <Icon name="user" size={24} />
                </span>
              ))}
            </span>
            <span className="strong">
              {t('detail.places', { taken: view.taken, places: plan.places })}
            </span>
          </div>
          {review}
          {!(rejected && state !== 'own') && answer}
          {managing && plan.posterId === viewerId && (
            <div className="row" style={{ gap: 8 }}>
              <PushLink
                small
                color="brown"
                href={routes.editPlan(plan.id)}
                label={t('detail.edit')}
              />
              <CancelPlan planId={plan.id} />
            </div>
          )}
        </aside>
      </div>

      <div className="tp-below">
        {inGroup && (
          <section className="tp-group" aria-labelledby="group-title">
            <div className="between">
              <h2 className="t2" id="group-title">
                {t('manage.title')}
              </h2>
              {/* A woman who joined has it on the ticket. */}
              {state === 'own' && view.threadId && (
                <Link className="btn btn-line btn-sm" href={routes.thread(view.threadId)}>
                  <Icon name="chat" />
                  {t('manage.groupChat')}
                </Link>
              )}
            </div>

            {managing && (
              <>
                <h3 className="lbl">{t('manage.requests')}</h3>
                {requests.length === 0 && <p className="muted">{t('manage.noRequests')}</p>}
                {reviewing && requests.length > 0 && (
                  <p className="hint">{t('manage.reviewing')}</p>
                )}
                {left === 0 && requests.length > 0 && <p className="hint">{t('manage.full')}</p>}
                {requests.length > 0 && (
                  <ul className="tp-asks">
                    {requests.map((r) => (
                      <li key={r.memberId}>
                        <Avatar
                          name={r.profile.firstName}
                          photo={showPhotos ? r.profile.photo : undefined}
                          verified
                        />
                        <div className="tk-who">
                          <Link className="tp-name" href={routes.member(r.memberId)}>
                            {r.profile.firstName}
                          </Link>
                          {r.message && <span>{`“${r.message}”`}</span>}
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
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            <h3 className="lbl">{t('manage.companions')}</h3>
            {group.length === 0 ? (
              <p className="muted">{t('manage.noCompanions')}</p>
            ) : (
              <ul className="tp-people">
                {group.map((c) => (
                  <li key={c.memberId}>
                    <Avatar
                      name={c.profile.firstName}
                      photo={showPhotos ? c.profile.photo : undefined}
                      verified
                    />
                    <div className="tk-who">
                      <Link className="tp-name" href={routes.member(c.memberId)}>
                        {c.profile.firstName}
                      </Link>
                      <span>
                        {c.memberId === viewerId
                          ? t('manage.you')
                          : c.role === 'cohost'
                            ? t('manage.cohost')
                            : t('manage.member')}
                      </span>
                    </div>
                    {managing && c.memberId !== viewerId && (
                      <MemberControls
                        planId={plan.id}
                        memberId={c.memberId}
                        name={c.profile.firstName}
                        cohost={c.role === 'cohost'}
                        isPoster={plan.posterId === viewerId}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {viewer && !ended && (
          <TripShareCard memberId={viewer.id} kind="plan" subjectId={plan.id} now={now} />
        )}
      </div>

      {plan.posterId !== viewerId && (
        <Link className="quiet link" href={routes.report({ kind: 'plan', id: plan.id })}>
          {t('detail.reportPlan')}
        </Link>
      )}
    </div>
  );
}
