import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense, type ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon, type IconName } from '@/components/Icon';
import { Photo } from '@/components/Photo';
import { eventDay } from '@/features/events/format';
import type { AccountMode } from '@/lib/account-rules';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { hoursLeft, isWaiting } from '@/lib/stay-rules';
import { getAccountSummary, type AccountSummary } from '@/server/services/account';
import type { EventView } from '@/server/services/events';
import type { PlanView } from '@/server/services/plans';
import type { Member } from '@/types/member';
import { AccountLinks } from './AccountLinks';
import { Alerts } from './Alerts';
import { followUp, type Todo } from './follow-up';
import { HostingLinks } from './HostingSection';
import { RequestTabs } from './RequestTabs';
import { SavedStays, SavedStaysSkeleton } from './SavedStays';

/** "Thu" and "8", for the day tile in front of a date. */
function dayTile(iso: string): { weekday: string; day: number } {
  const date = new Date(`${iso}T00:00:00Z`);
  return {
    weekday: date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
    day: date.getUTCDate(),
  };
}

/**
 * The working part of her account: what needs her, her numbers, her requests both ways,
 * what is coming up, and the rest of her account beside it.
 */
export async function AccountDashboard({ member, mode }: { member: Member; mode: AccountMode }) {
  await connection();
  const now = new Date();
  const summary = await getAccountSummary(member, mode, now);
  const todos = followUp(summary, member, now);

  return (
    <>
      <NeedsYou todos={todos} />
      <Counters summary={summary} />
      <div className="acc-grid">
        <div className="acc-main">
          <Requests summary={summary} now={now} />
          <ComingUp summary={summary} />
          <Suspense fallback={<SavedStaysSkeleton />}>
            <SavedStays memberId={member.id} />
          </Suspense>
        </div>
        <div className="acc-side">
          {summary.host && (
            <HostingLinks
              waiting={summary.host.waiting.length}
              hasListings={summary.host.hasListings}
            />
          )}
          <Suspense fallback={null}>
            <Alerts memberId={member.id} />
          </Suspense>
          <AccountLinks />
        </div>
      </div>
    </>
  );
}

export function AccountDashboardSkeleton() {
  return (
    <div className="col" role="status" aria-label="Loading">
      <div className="card skel" style={{ minHeight: 220 }} />
      <div className="card skel" style={{ minHeight: 140 }} />
    </div>
  );
}

const todoIcon: Record<Todo['kind'], IconName> = {
  answerStay: 'bell',
  answerQuestion: 'chat',
  eventRequests: 'users',
  planRequests: 'users',
  arrival: 'home',
  review: 'star',
  verify: 'idcard',
  photo: 'user',
  contacts: 'shield',
};

/** Answers she owes are teal buttons; the rest are quieter. */
const urgent = new Set<Todo['kind']>([
  'answerStay',
  'answerQuestion',
  'eventRequests',
  'planRequests',
  'verify',
]);

async function NeedsYou({ todos }: { todos: Todo[] }) {
  const t = await getTranslations('account.home');
  const tc = await getTranslations('common');

  function text(todo: Todo): { title: ReactNode; sub?: ReactNode } {
    switch (todo.kind) {
      case 'answerStay':
        return {
          title: t('todo.answerStay.title', {
            name: todo.name,
            dates: tc('dateRange', {
              from: formatDayMonth(todo.from),
              to: formatDayMonth(todo.to),
            }),
          }),
          sub: (
            <>
              {t('todo.answerStay.sub', { listing: todo.listing })} ·{' '}
              <span className="acc-due">{t('todo.answerStay.due', { hours: todo.hours })}</span>
            </>
          ),
        };
      case 'answerQuestion':
        return {
          title: t('todo.answerQuestion.title', { host: todo.host }),
          sub: t('todo.answerQuestion.sub', { listing: todo.listing }),
        };
      case 'eventRequests':
        return { title: t('todo.eventRequests.title', { count: todo.count, title: todo.title }) };
      case 'planRequests':
        return { title: t('todo.planRequests.title', { count: todo.count, route: todo.route }) };
      case 'arrival':
        return {
          title: t('todo.arrival.title', { name: todo.name, day: eventDay(todo.day) }),
          sub: t('todo.arrival.sub', { listing: todo.listing }),
        };
      case 'review':
        return {
          title: t('todo.review.title', { name: todo.name }),
          sub: t('todo.review.sub', { title: todo.title, days: todo.daysLeft }),
        };
      default:
        return { title: t(`todo.${todo.kind}.title`), sub: t(`todo.${todo.kind}.sub`) };
    }
  }

  return (
    <section className="card acc-card" aria-labelledby="needs-title">
      <div className="acc-h">
        <h2 className="h4" id="needs-title">
          {t('needs.title')}
        </h2>
        {todos.length > 0 && (
          <span className="acc-n gold" role="status">
            <span aria-hidden="true">{todos.length}</span>
            <span className="sr-only">{t('needs.count', { count: todos.length })}</span>
          </span>
        )}
      </div>
      {todos.length === 0 ? (
        <p className="muted">{t('needs.clear')}</p>
      ) : (
        <ul className="acc-todos">
          {todos.map((todo) => {
            const { title, sub } = text(todo);
            const action = t(`todo.${todo.kind}.action`);
            return (
              <li key={todo.id} className="acc-todo">
                <span className={urgent.has(todo.kind) ? 'acc-ic' : 'acc-ic teal'}>
                  <Icon name={todoIcon[todo.kind]} size={20} />
                </span>
                <span className="acc-txt">
                  <b>{title}</b>
                  {sub && <span className="small">{sub}</span>}
                </span>
                <Link
                  className={urgent.has(todo.kind) ? 'btn btn-teal btn-sm' : 'btn btn-line btn-sm'}
                  href={todo.href}
                >
                  {action}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

interface Counter {
  key: string;
  icon: IconName;
  label: string;
  value: number;
  sub?: string;
}

async function Counters({ summary }: { summary: AccountSummary }) {
  const t = await getTranslations('account.home.counters');
  const now = new Date();
  let counters: Counter[];
  if (summary.mode === 'host') {
    const host = summary.host;
    const first = host?.waiting[0];
    const arriving = host?.arrivals[0];
    counters = [
      {
        key: 'live',
        icon: 'home',
        label: t('liveListings'),
        value: host?.liveListings ?? 0,
        sub: host?.pausedListings ? t('paused', { count: host.pausedListings }) : undefined,
      },
      {
        key: 'waiting',
        icon: 'bell',
        label: t('requestsWaiting'),
        value: host?.waiting.length ?? 0,
        sub: first ? t('oldest', { hours: hoursLeft(first.stay, now) }) : undefined,
      },
      {
        key: 'arriving',
        icon: 'calendar',
        label: t('arriving'),
        value: host?.arrivals.length ?? 0,
        sub: arriving
          ? t('arrivingNext', {
              name: arriving.guest.firstName,
              day: eventDay(arriving.stay.checkIn),
            })
          : undefined,
      },
      { key: 'hosted', icon: 'star', label: t('hosted'), value: host?.staysHosted ?? 0 },
    ];
  } else if (summary.mode === 'organizer') {
    const reviewing = summary.organizing.filter((v) => v.event.state === 'underReview').length;
    counters = [
      {
        key: 'events',
        icon: 'calendar',
        label: t('events'),
        value: summary.organizing.length,
        sub: reviewing ? t('underReview', { count: reviewing }) : undefined,
      },
      {
        key: 'requests',
        icon: 'bell',
        label: t('joinRequests'),
        value: summary.eventRequests.length,
      },
      {
        key: 'going',
        icon: 'users',
        label: t('going'),
        value: summary.organizing.reduce((n, v) => n + v.going, 0),
        sub: summary.organizing.length > 1 ? t('goingAcross') : undefined,
      },
      { key: 'plans', icon: 'map', label: t('plans'), value: summary.plans.length },
    ];
  } else {
    const next = summary.nextStay;
    const waiting = summary.sentStays.filter((v) => isWaiting(v.status)).length;
    counters = [
      {
        key: 'upcoming',
        icon: 'calendar',
        label: t('upcoming'),
        value: summary.upcomingStays,
        sub: next
          ? t('nextStay', {
              city: next.listing.neighbourhood,
              day: formatDayMonth(next.stay.checkIn),
            })
          : undefined,
      },
      {
        key: 'sent',
        icon: 'send',
        label: t('sent'),
        value: waiting + summary.sentPlans.length + summary.sentEvents.length,
      },
      {
        key: 'trips',
        icon: 'map',
        label: t('plansEvents'),
        value: summary.plans.length + summary.events.filter((v) => !v.isOrganizer).length,
      },
      { key: 'saved', icon: 'heart', label: t('saved'), value: summary.savedStays },
    ];
  }

  return (
    <ul className="acc-kpis" aria-label={t('label')}>
      {counters.map((c) => (
        <li key={c.key} className="acc-kpi">
          <span className="acc-k">
            <Icon name={c.icon} size={20} />
            {c.label}
          </span>
          <b>{c.value}</b>
          {c.sub && <span className="small muted">{c.sub}</span>}
        </li>
      ))}
    </ul>
  );
}

function Row({
  lead,
  title,
  sub,
  tags,
  actions,
}: {
  lead: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  tags?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <li className="acc-req">
      {lead}
      <div className="acc-txt">
        <b>{title}</b>
        {sub && <span className="small">{sub}</span>}
        {tags && <span className="acc-tags">{tags}</span>}
      </div>
      <div className="acc-acts">{actions}</div>
    </li>
  );
}

async function Requests({ summary, now }: { summary: AccountSummary; now: Date }) {
  const t = await getTranslations('account.home.requests');
  const tc = await getTranslations('common');
  const dates = (from: string, to: string) =>
    tc('dateRange', { from: formatDayMonth(from), to: formatDayMonth(to) });
  const open = (action: string, name: string, href: string, primary = true) => (
    <Link
      className={primary ? 'btn btn-teal btn-sm' : 'btn btn-line btn-sm'}
      href={href}
      aria-label={t('label', { action, name })}
    >
      {action}
    </Link>
  );

  const incoming = [
    ...(summary.host?.waiting ?? []).map((v) => (
      <Row
        key={`stay-${v.stay.id}`}
        lead={<Avatar name={v.guest.firstName} photo={v.guest.photo} />}
        title={t('stayIn', {
          name: v.guest.firstName,
          dates: dates(v.stay.checkIn, v.stay.checkOut),
          guests: v.stay.guests,
        })}
        sub={v.listing.title}
        tags={
          <span className="tag acc-tag-due">{t('dueIn', { hours: hoursLeft(v.stay, now) })}</span>
        }
        actions={open(t('review'), v.guest.firstName, routes.hostingStay(v.stay.id))}
      />
    )),
    ...summary.eventRequests.map(({ event, request }) => (
      <Row
        key={`event-${event.event.id}-${request.rsvp.memberId}`}
        lead={<Avatar name={request.profile.firstName} photo={request.profile.photo} />}
        title={t('wantsToJoin', { name: request.profile.firstName })}
        sub={`${event.event.title} · ${eventDay(event.event.date)} · ${event.event.startTime}`}
        actions={open(
          t('answer'),
          request.profile.firstName,
          routes.eventAttendees(event.event.id),
        )}
      />
    )),
    ...summary.planRequests.map(({ plan, request }) => (
      <Row
        key={`plan-${plan.plan.id}-${request.memberId}`}
        lead={<Avatar name={request.profile.firstName} photo={request.profile.photo} />}
        title={t('wantsToJoin', { name: request.profile.firstName })}
        sub={`${plan.plan.route.join(' → ')} · ${dates(plan.plan.startDate, plan.plan.endDate)}`}
        actions={open(t('answer'), request.profile.firstName, routes.plan(plan.plan.id))}
      />
    )),
  ];

  const stayTag = (v: AccountSummary['sentStays'][number]) => {
    const host = v.listing.host.firstName;
    if (v.status === 'question')
      return <span className="tag acc-tag-due">{t('question', { name: host })}</span>;
    if (isWaiting(v.status)) {
      return (
        <span className="tag acc-tag-due">
          {t('waitingFor', { name: host, hours: hoursLeft(v.stay, now) })}
        </span>
      );
    }
    if (v.status === 'confirmed') return <span className="tag tag-teal">{t('confirmed')}</span>;
    return <span className="tag">{t(v.status === 'expired' ? 'expired' : 'declined')}</span>;
  };

  const outgoing = [
    ...summary.sentStays.map((v) => (
      <Row
        key={`stay-${v.stay.id}`}
        lead={<Photo src={v.listing.photo.src} alt="" className="acc-thumb" sizes="64px" />}
        title={`${v.listing.title} · ${dates(v.stay.checkIn, v.stay.checkOut)}`}
        sub={t('hostedBy', { name: v.listing.host.firstName })}
        tags={stayTag(v)}
        actions={open(
          t('open'),
          v.listing.title,
          routes.stay(v.stay.id),
          v.status !== 'declined' && v.status !== 'expired',
        )}
      />
    )),
    ...summary.sentPlans.map((v) => {
      const route = v.plan.route.join(' → ');
      return (
        <Row
          key={`plan-${v.plan.id}`}
          lead={<Avatar name={v.poster.firstName} photo={v.poster.photo} />}
          title={route}
          sub={`${t('postedBy', { name: v.poster.firstName })} · ${dates(v.plan.startDate, v.plan.endDate)}`}
          tags={
            <span className="tag acc-tag-due">
              {t('waitingPlan', { name: v.poster.firstName })}
            </span>
          }
          actions={open(t('open'), route, routes.plan(v.plan.id), false)}
        />
      );
    }),
    ...summary.sentEvents.map((v) => (
      <Row
        key={`event-${v.event.id}`}
        lead={<Avatar name={v.organizer.firstName} photo={v.organizer.photo} />}
        title={v.event.title}
        sub={`${eventDay(v.event.date)} · ${v.event.startTime}`}
        tags={<span className="tag acc-tag-due">{t('waitingEvent')}</span>}
        actions={open(t('open'), v.event.title, routes.event(v.event.id), false)}
      />
    )),
  ];

  const panel = (rows: ReactNode[], empty: ReactNode) =>
    rows.length > 0 ? <ul className="acc-list">{rows}</ul> : empty;

  return (
    <section className="card acc-card" aria-labelledby="requests-title">
      <div className="acc-h">
        <h2 className="h4" id="requests-title">
          {t('title')}
        </h2>
      </div>
      <RequestTabs
        label={t('title')}
        initial={incoming.length > 0 ? 'in' : 'out'}
        tabs={[
          {
            id: 'in',
            label: t('tabIn'),
            count: incoming.length,
            panel: panel(incoming, <p className="acc-empty">{t('emptyIn')}</p>),
          },
          {
            id: 'out',
            label: t('tabOut'),
            count: outgoing.length,
            panel: panel(
              outgoing,
              <div className="acc-empty">
                <p>{t('emptyOut')}</p>
              </div>,
            ),
          },
        ]}
      />
    </section>
  );
}

async function ComingUp({ summary }: { summary: AccountSummary }) {
  const t = await getTranslations('account.home.comingUp');
  const tm = await getTranslations('account.myTrips');
  const tp = await getTranslations('plans');
  const tc = await getTranslations('common');
  const arrivals = summary.host?.arrivals ?? [];
  const next = summary.nextStay;

  const eventRole = (v: EventView) =>
    v.isOrganizer || v.event.state === 'rejected'
      ? v.event.state === 'live'
        ? tm('eventStates.organizing')
        : tm(
            `eventStates.${v.takenDown ? 'takenDown' : (v.event.state as 'underReview' | 'rejected')}`,
          )
      : tm(`eventStates.${v.mine!.status as 'going' | 'waitlist' | 'requested'}`);
  const planRole = (v: PlanView) =>
    v.plan.state === 'rejected' || (v.state === 'own' && v.plan.state === 'underReview')
      ? tm(`eventStates.${v.takenDown ? 'takenDown' : v.plan.state}`)
      : v.state === 'own'
        ? tp('roleOwn')
        : tp('roleIn');
  /** Why a moderator refused it, for the woman who posted it. */
  const refused = (reason: string | undefined, own: boolean) =>
    own && reason ? ` · ${tm('refusedReason', { reason })}` : '';

  const trips = [
    ...summary.events.map((v) => ({
      key: `event-${v.event.id}`,
      day: v.event.date,
      href: routes.event(v.event.id),
      title: v.event.title,
      sub: `${eventDay(v.event.date)} · ${v.event.startTime}${refused(v.event.rejectionReason, v.isOrganizer)}`,
      role: eventRole(v),
    })),
    ...summary.plans.map((v) => ({
      key: `plan-${v.plan.id}`,
      day: v.plan.startDate,
      href: routes.plan(v.plan.id),
      title: v.plan.route.join(' → '),
      sub: `${tc('dateRange', {
        from: formatDayMonth(v.plan.startDate),
        to: formatDayMonth(v.plan.endDate),
      })}${refused(v.plan.rejectionReason, v.state === 'own')}`,
      role: planRole(v),
    })),
  ].sort((a, b) => a.day.localeCompare(b.day));

  const nothing = arrivals.length === 0 && !next && trips.length === 0;

  return (
    <section className="card acc-card" aria-labelledby="coming-title">
      <div className="acc-h">
        <h2 className="h4" id="coming-title">
          {t('title')}
        </h2>
      </div>
      {nothing && <p className="acc-empty">{t('empty')}</p>}

      {arrivals.length > 0 && (
        <>
          <h3 className="eyebrow">{t('guests')}</h3>
          <ul className="acc-mini">
            {arrivals.map((v) => {
              const tile = dayTile(v.stay.checkIn);
              return (
                <li key={v.stay.id}>
                  <Link href={routes.hostingStay(v.stay.id)}>
                    <span className="acc-day" aria-hidden="true">
                      {tile.weekday}
                      <em>{tile.day}</em>
                    </span>
                    <span className="acc-txt">
                      <b>{t('arrives', { name: v.guest.firstName })}</b>
                      <span className="small">
                        {v.listing.title} ·{' '}
                        {tc('dateRange', {
                          from: formatDayMonth(v.stay.checkIn),
                          to: formatDayMonth(v.stay.checkOut),
                        })}
                      </span>
                    </span>
                    <Icon name="chevron" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {next && (
        <>
          <h3 className="eyebrow">{t('nextStay')}</h3>
          <div className="acc-next">
            <Photo
              src={next.listing.photo.src}
              alt={next.listing.photo.alt}
              className="ratio-43"
              sizes="(max-width: 700px) 100vw, 220px"
            />
            <div className="col-s">
              <b className="acc-next-t">{next.listing.title}</b>
              <span className="small">
                {t('hostedBy', {
                  place: `${next.listing.neighbourhood}, ${next.listing.city}`,
                  name: next.listing.host.firstName,
                })}
              </span>
              <span className="small">
                {t('datesPlain', {
                  from: formatDayMonth(next.stay.checkIn),
                  to: formatDayMonth(next.stay.checkOut),
                  guests: next.stay.guests,
                })}
              </span>
              <div className="row">
                <Link className="btn btn-teal btn-sm" href={routes.stay(next.stay.id)}>
                  {t('openStay')}
                </Link>
              </div>
            </div>
          </div>
        </>
      )}

      {trips.length > 0 && (
        <>
          <h3 className="eyebrow">{t('plansEvents')}</h3>
          <ul className="acc-mini">
            {trips.map((trip) => {
              const tile = dayTile(trip.day);
              return (
                <li key={trip.key}>
                  <Link href={trip.href} aria-label={tm('openLabel', { name: trip.title })}>
                    <span className="acc-day" aria-hidden="true">
                      {tile.weekday}
                      <em>{tile.day}</em>
                    </span>
                    <span className="acc-txt">
                      <b>{trip.title}</b>
                      <span className="small">
                        {trip.sub} · {trip.role}
                      </span>
                    </span>
                    <Icon name="chevron" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="row acc-more">
        {summary.traveler && (
          <Link className="btn btn-line btn-sm" href={routes.myStays}>
            {t('myStays')}
          </Link>
        )}
        <Link className="btn btn-ghost btn-sm" href={routes.plans}>
          {tm('findPlan')}
        </Link>
        <Link className="btn btn-ghost btn-sm" href={routes.postPlan}>
          {tm('postPlan')}
        </Link>
        <Link className="btn btn-ghost btn-sm" href={routes.events}>
          {tm('findEvent')}
        </Link>
      </div>
    </section>
  );
}
