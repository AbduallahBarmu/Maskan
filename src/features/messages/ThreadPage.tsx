import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { MockHint } from '@/components/MockHint';
import { Note } from '@/components/Note';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { statusTag } from '@/features/stays/status';
import { formatDayMonth } from '@/lib/listings';
import { isRead } from '@/lib/message-rules';
import { MOCK_MODE, MOCK_SEND_FAIL_WORD } from '@/lib/mock-mode';
import { routes } from '@/lib/routes';
import { getThread } from '@/server/services/messages';
import { getCurrentMember } from '@/server/services/session';
import { Conversation, type ShownMessage } from './Conversation';
import { TermsAgreed } from './TermsAgreed';
import { chatTime } from './time';
import { UnblockButton } from './UnblockButton';
import { HeldNotice } from '@/features/safety/StandingBanner';
import { canAct } from '@/server/services/reports';

export async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const now = new Date();
  const member = await getCurrentMember();
  const view = await getThread(member.id, id, now);
  if (!view) notFound();

  const t = await getTranslations('messages');
  // A plan's or event's group chat links back to it (its id follows `thread-plan-` or `thread-event-`).
  const groupKind =
    view.thread.kind === 'plan' || view.thread.kind === 'event' ? view.thread.kind : null;
  const groupId = groupKind ? view.thread.id.slice(`thread-${groupKind}-`.length) : '';
  const groupSubject = groupKind
    ? {
        href: groupKind === 'plan' ? routes.plan(groupId) : routes.event(groupId),
        label: groupKind === 'plan' ? t('openPlan') : t('openEvent'),
      }
    : null;
  const tc = await getTranslations('common');
  const root = await getTranslations();
  const { thread, other, stay, name } = view;
  const group = thread.kind !== 'stay';

  const shown: ShownMessage[] = thread.messages.map((m) => {
    const mine = m.senderId === member.id;
    const time = chatTime(m.sentAt, now);
    return {
      id: m.id,
      mine,
      body: m.body,
      meta: mine ? t(isRead(thread, m) ? 'read' : 'sent', { time }) : time,
      sender: group && !mine ? view.members[m.senderId]?.firstName : undefined,
    };
  });

  const isHost = !!stay && stay.listing.host.memberId === member.id;
  const paid = !!stay && stay.listing.price.amount !== null;
  const held = !canAct(member);
  const canSend = !view.blocked && !view.blockedBy && !held;
  const tag = stay ? statusTag(stay, now, root) : null;

  return (
    <div className="col-l">
      <Link className="quiet link" href={routes.messages}>
        <Icon name="arrowLeft" size={16} />
        {t('back')}
      </Link>
      <div className="split">
        <div className="col">
          <div className="card" style={{ padding: 16 }}>
            <div className="li">
              <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
                <Avatar name={name} photo={view.photo} verified />
                <div className="col-s" style={{ gap: 0 }}>
                  <h1 className="strong nm" style={{ fontSize: 'inherit', margin: 0 }}>
                    {name}
                  </h1>
                  <span className="muted">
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
              </div>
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
            <div className="row">
              {other && (
                <Link className="btn btn-ghost" href={routes.member(other.id)}>
                  {t('profile')}
                </Link>
              )}
              <Link className="btn btn-ghost" href={routes.threadReport(thread.id)}>
                {t('report')}
              </Link>
              {other && !view.blocked && (
                <Link className="btn btn-ghost" href={routes.threadBlock(thread.id)}>
                  {t('block')}
                </Link>
              )}
            </div>
          </div>

          {paid ? (
            <Note icon="coin">{t('payNote')}</Note>
          ) : (
            <Note icon="shield" tone="teal">
              {t('keepOnMaskan')}
            </Note>
          )}
          {view.flagged && <Note icon="flag">{t('scanNote')}</Note>}
          {view.blocked && (
            <div className="note">
              <Icon name="lock" size={22} />
              <span>{t('blockedBanner', { name })}</span>
              <UnblockButton threadId={thread.id} />
            </div>
          )}
          {view.blockedBy && <Note icon="lock">{t('blockedBy')}</Note>}
          {MOCK_MODE && isHost && <MockHint>{tc('mockHint', { hint: t('mockAsHost') })}</MockHint>}
          {MOCK_MODE && canSend && (
            <MockHint>
              {tc('mockHint', { hint: t('mockFail', { word: MOCK_SEND_FAIL_WORD }) })}
            </MockHint>
          )}

          {held && <HeldNotice />}
          <Conversation
            threadId={thread.id}
            messages={shown}
            canSend={canSend}
            placeholder={group ? t('placeholderGroup') : t('placeholder', { name })}
          />
        </div>

        {stay ? (
          <aside className="card" aria-labelledby="chat-stay">
            <h2 className="t2" id="chat-stay">
              {isHost ? t('theirStay') : t('yourStay')}
            </h2>
            <p className="strong">
              {stay.listing.title.includes(stay.listing.neighbourhood)
                ? stay.listing.title
                : `${stay.listing.title}, ${stay.listing.neighbourhood}`}
            </p>
            <p className="muted">
              {t('stayLine', {
                dates: tc('dateRange', {
                  from: formatDayMonth(stay.stay.checkIn),
                  to: formatDayMonth(stay.stay.checkOut),
                }),
                guests: stay.stay.guests,
                host: isHost ? root('hosting.request.you') : stay.listing.host.firstName,
              })}
            </p>
            {tag && (
              <span>
                <span className={tag.tone === 'plain' ? 'tag' : `tag tag-${tag.tone}`}>
                  {tag.label}
                </span>
              </span>
            )}
            {paid && stay.status === 'confirmed' && (
              <div className="col-s">
                <span className="lbl">{t('terms.title')}</span>
                {stay.stay.termsAgreed?.guest && stay.stay.termsAgreed?.host ? (
                  <span>
                    <span className="tag tag-teal">{t('terms.both')}</span>
                  </span>
                ) : stay.stay.termsAgreed?.[isHost ? 'host' : 'guest'] ? (
                  <p className="hint">{t('terms.waiting', { name })}</p>
                ) : (
                  <>
                    <p className="hint">{t('terms.body')}</p>
                    <TermsAgreed threadId={thread.id} stayId={stay.stay.id} />
                  </>
                )}
              </div>
            )}
            <div>
              <Link
                className="btn btn-line"
                href={isHost ? routes.hostingStay(stay.stay.id) : routes.stay(stay.stay.id)}
              >
                {t('openStay')}
              </Link>
            </div>
          </aside>
        ) : (
          <aside className="card" aria-labelledby="chat-members">
            <h2 className="t2" id="chat-members">
              {t('inChat')}
            </h2>
            {Object.values(view.members).map((m) => (
              <div key={m.id} className="row">
                <Avatar name={m.firstName} photo={m.photo} verified={m.tier !== 'pending'} />
                <Link className="link" href={routes.member(m.id)}>
                  {m.firstName}
                </Link>
              </div>
            ))}
            {groupSubject && (
              <div>
                <Link className="btn btn-line" href={groupSubject.href}>
                  {groupSubject.label}
                </Link>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
