import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Note } from '@/components/Note';
import { Photo } from '@/components/Photo';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { HeldNotice } from '@/features/safety/StandingBanner';
import { TripShareCard } from '@/features/safety/TripShareCard';
import { statusTag } from '@/features/stays/status';
import { formatDayMonth } from '@/lib/listings';
import { isRead, MASKAN_SENDER } from '@/lib/message-rules';
import { routes } from '@/lib/routes';
import { getThread } from '@/server/services/messages';
import { canAct } from '@/server/services/reports';
import { getCurrentMember } from '@/server/services/session';
import { ChatMenu, type ChatMenuItem } from './ChatMenu';
import { Conversation, type ShownMessage } from './Conversation';
import { PayBanner } from './PayBanner';
import { ChatPanes, StayPane, ViewStayButton } from './StayPane';
import { TermsAgreed } from './TermsAgreed';
import { chatTime, dayLabel } from './time';
import { UnblockButton } from './UnblockButton';

/** The open chat (middle pane) and its stay or members (right pane). */
export async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const member = await getCurrentMember();
  const view = await getThread(member.id, id, now);
  if (!view) notFound();

  const t = await getTranslations('messages');
  const tc = await getTranslations('common');
  const root = await getTranslations();
  const { thread, other, stay, name } = view;
  const group = thread.kind !== 'stay';
  // A plan's or event's group chat links back to it (its id follows `thread-plan-` or `thread-event-`).
  const groupKind = thread.kind === 'plan' || thread.kind === 'event' ? thread.kind : null;
  const groupId = groupKind ? thread.id.slice(`thread-${groupKind}-`.length) : '';
  const groupSubject = groupKind
    ? {
        href: groupKind === 'plan' ? routes.plan(groupId) : routes.event(groupId),
        label: groupKind === 'plan' ? t('openPlan') : t('openEvent'),
      }
    : null;

  const day = (iso: string) => {
    const label = dayLabel(iso, now);
    return label.kind === 'text' ? label.text : t(label.kind);
  };
  const shown: ShownMessage[] = thread.messages.map((m) => {
    const mine = m.senderId === member.id;
    const system = m.senderId === MASKAN_SENDER;
    const time = chatTime(m.sentAt, now);
    return {
      id: m.id,
      mine,
      body: m.body,
      meta: mine ? t(isRead(thread, m) ? 'read' : 'sent', { time }) : time,
      system,
      sender: system
        ? t('fromMaskan')
        : group && !mine
          ? view.members[m.senderId]?.firstName
          : undefined,
      day: day(m.sentAt),
    };
  });

  const isHost = !!stay && stay.listing.host.memberId === member.id;
  const paid = !!stay && stay.listing.price.amount !== null;
  const held = !canAct(member);
  const canSend = !view.blocked && !view.blockedBy && !held;
  const tag = stay ? statusTag(stay, now, root) : null;
  const faces = Object.values(view.members).slice(0, 2);

  const menu: ChatMenuItem[] = [
    ...(other ? [{ href: routes.member(other.id), label: t('profile') }] : []),
    { href: routes.threadReport(thread.id), label: t('report'), danger: true },
    ...(other && !view.blocked
      ? [{ href: routes.threadBlock(thread.id), label: t('block'), danger: true }]
      : []),
  ];
  const paneTitle = stay ? t(isHost ? 'theirStay' : 'yourStay') : t('inChat');

  return (
    <ChatPanes>
      <section className="mx-chat" aria-labelledby="chat-name">
        <header className="mx-head">
          <Link className="icobtn back" href={routes.messages} aria-label={t('back')}>
            <Icon name="arrowLeft" size={20} />
          </Link>
          {group && faces.length > 1 ? (
            <span className="stack sm" aria-hidden="true">
              {faces.map((m) => (
                <Avatar key={m.id} name={m.firstName} photo={m.photo} size="sm" />
              ))}
            </span>
          ) : (
            <Avatar name={name} photo={view.photo} verified={!!other && other.tier !== 'pending'} />
          )}
          <div className="mx-who">
            <div className="top">
              <h2 className="mx-name" id="chat-name">
                {name}
              </h2>
              {other && other.tier !== 'pending' && (
                <VerifiedBadge
                  label={tc('verified')}
                  detail={
                    other.checkedOn
                      ? tc('checked', { date: formatDayMonth(other.checkedOn) })
                      : undefined
                  }
                />
              )}
            </div>
            <span className="mx-sub">
              {other
                ? t('otherLine', {
                    role: t(isHost ? 'roles.guest' : 'roles.host'),
                    city: stay?.listing.neighbourhood ?? other.city,
                    languages: other.languages.join(', '),
                  })
                : t('groupLine', {
                    kind: thread.kind,
                    count: thread.memberIds.length - 1,
                  })}
            </span>
          </div>
          <div className="mx-acts">
            <Link className="btn btn-ghost safe" href={routes.trust} aria-label={t('safety')}>
              <Icon name="shield" />
              <span className="lbl">{t('safety')}</span>
            </Link>
            <ViewStayButton
              label={stay ? t('viewStay') : t('viewMembers')}
              icon={stay ? 'home' : 'users'}
            />
            <ChatMenu label={t('more')} items={menu} />
          </div>
        </header>

        <PayBanner threadId={thread.id} paid={paid} />
        {(view.flagged || view.blocked || view.blockedBy || held) && (
          <div className="mx-notes">
            {view.flagged && <Note icon="flag">{t('scanNote')}</Note>}
            {view.blocked && (
              <div className="note">
                <Icon name="lock" size={22} />
                <span>{t('blockedBanner', { name })}</span>
                <UnblockButton threadId={thread.id} />
              </div>
            )}
            {view.blockedBy && <Note icon="lock">{t('blockedBy')}</Note>}
            {held && <HeldNotice />}
          </div>
        )}

        <Conversation
          threadId={thread.id}
          messages={shown}
          canSend={canSend}
          today={t('today')}
          placeholder={group ? t('placeholderGroup') : t('placeholder', { name })}
        />
      </section>

      <StayPane label={stay ? t('stayPane') : t('membersPane')} title={paneTitle}>
        <h2 className="eyebrow mx-side-title">{paneTitle}</h2>
        {stay ? (
          <>
            <Photo
              src={stay.listing.photo.src}
              alt={stay.listing.photo.alt}
              className="stayph"
              sizes="(max-width: 1100px) 380px, 25vw"
            >
              <span className="lbl">
                {stay.listing.host.firstName} · {stay.listing.neighbourhood}
              </span>
            </Photo>
            <div className="col-s" style={{ gap: 4 }}>
              <h3 className="stayname">{stay.listing.title}</h3>
              <span className="stayloc">
                {stay.listing.neighbourhood}, {stay.listing.city}
              </span>
            </div>
            <div className="badges">
              {tag && (
                <span className={tag.tone === 'plain' ? 'tag' : `tag tag-${tag.tone}`}>
                  {tag.label}
                </span>
              )}
              {stay.listing.host.tier !== 'pending' && (
                <span className="tag tag-teal">
                  <Icon name="check" size={13} />
                  {tc('verified')}
                </span>
              )}
              {stay.listing.homeType === 'women-only' && (
                <span className="tag tag-mint">{root('search.card.tags.womenOnly')}</span>
              )}
              {stay.listing.halalKitchen && (
                <span className="tag tag-gold">{root('search.card.tags.halal')}</span>
              )}
            </div>
            <dl className="dbox">
              <div>
                <dt>{t('checkIn')}</dt>
                <dd>{formatDayMonth(stay.stay.checkIn)}</dd>
              </div>
              <div>
                <dt>{t('checkOut')}</dt>
                <dd>{formatDayMonth(stay.stay.checkOut)}</dd>
              </div>
              <div>
                <dt>{t('guests')}</dt>
                <dd>{t('guestCount', { count: stay.stay.guests })}</dd>
              </div>
            </dl>
            {paid && stay.status === 'confirmed' ? (
              <div className="paybox">
                <h3>{t('terms.title')}</h3>
                {stay.stay.termsAgreed?.guest && stay.stay.termsAgreed?.host ? (
                  <span>
                    <span className="tag tag-teal">{t('terms.both')}</span>
                  </span>
                ) : stay.stay.termsAgreed?.[isHost ? 'host' : 'guest'] ? (
                  <p>{t('terms.waiting', { name })}</p>
                ) : (
                  <>
                    <p>{t('terms.body')}</p>
                    <TermsAgreed threadId={thread.id} stayId={stay.stay.id} />
                  </>
                )}
                <Link
                  className="btn btn-line btn-full"
                  href={isHost ? routes.hostingStay(stay.stay.id) : routes.stay(stay.stay.id)}
                >
                  {t('openStay')}
                </Link>
              </div>
            ) : (
              <Link
                className="btn btn-line btn-full"
                href={isHost ? routes.hostingStay(stay.stay.id) : routes.stay(stay.stay.id)}
              >
                {t('openStay')}
              </Link>
            )}
            <h3 className="eyebrow">{t('safety')}</h3>
            <TripShareCard memberId={member.id} kind="stay" subjectId={stay.stay.id} now={now} />
            <Link className="linkbtn red" href={routes.threadReport(thread.id)}>
              <Icon name="flag" />
              {t('reportConcern')}
            </Link>
          </>
        ) : (
          <>
            <ul className="members">
              {Object.values(view.members).map((m) => (
                <li key={m.id}>
                  <Avatar
                    name={m.firstName}
                    photo={m.photo}
                    size="sm"
                    verified={m.tier !== 'pending'}
                  />
                  <Link className="link" href={routes.member(m.id)}>
                    {m.firstName}
                  </Link>
                </li>
              ))}
            </ul>
            {groupSubject && (
              <Link className="btn btn-line btn-full" href={groupSubject.href}>
                {groupSubject.label}
              </Link>
            )}
          </>
        )}
      </StayPane>
    </ChatPanes>
  );
}
