import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Icon, type IconName } from '@/components/Icon';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { readNoticeAction } from '@/server/actions/notices';
import { getUnreadNotices, type NoticeView } from '@/server/services/notices';
import type { NoticeKind } from '@/types/notice';

const icons: Record<NoticeKind, IconName> = {
  warning: 'flag',
  message: 'chat',
  hold: 'lock',
  reopened: 'check',
  appealKept: 'shield',
  appealUpheld: 'check',
  reportActed: 'flag',
  reportNoRule: 'flag',
  takenDown: 'close',
  restored: 'check',
  linkOnly: 'lock',
  reviewRemoved: 'close',
  reviewRestored: 'check',
  listingDeleted: 'close',
  stayCancelled: 'close',
  requestCancelled: 'close',
};

/** What she can open from a notice, or null when there is nothing to open. */
function hrefOf(n: NoticeView): string | null {
  switch (n.subject?.kind) {
    case 'plan':
      return routes.plan(n.subject.id);
    case 'event':
      return routes.event(n.subject.id);
    case 'listing':
      return routes.hostingListing(n.subject.id);
    case 'stay':
      return routes.stay(n.subject.id);
    case 'report':
      return routes.myReport(n.subject.id);
    case 'review':
      return routes.reviewAppeal(n.subject.id);
    default:
      if (n.kind === 'reviewRemoved' || n.kind === 'reviewRestored') return routes.accountReviews;
      return n.kind === 'hold' || n.kind === 'appealKept' ? routes.accountStanding : null;
  }
}

/** The date in Istanbul, "3 Jan". */
export const noticeDay = (iso: string) =>
  formatDayMonth(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(iso)),
  );

export async function NoticeList({ notices }: { notices: NoticeView[] }) {
  const t = await getTranslations('account.notices');
  return (
    <ul className="acc-todos">
      {notices.map((n) => {
        const href = hrefOf(n);
        const words = { title: n.title ?? '' };
        const title =
          n.subject?.kind === 'review' && (n.kind === 'appealKept' || n.kind === 'appealUpheld')
            ? t(`reviewAppeal.${n.kind}`, words)
            : t(`kind.${n.kind}`, words);
        return (
          <li key={n.id} className="acc-todo acc-notice">
            <span className={n.readAt ? 'acc-ic teal' : 'acc-ic'}>
              <Icon name={icons[n.kind]} size={20} />
            </span>
            <span className="acc-txt">
              <b>{title}</b>
              {n.kind === 'message' && n.title && <span className="small">{n.title}</span>}
              {n.text && <span className="acc-words">{n.text}</span>}
              {n.until && <span className="small">{t('until', { date: noticeDay(n.until) })}</span>}
              <span className="small muted">
                {n.readAt
                  ? t('read', { date: noticeDay(n.at) })
                  : t('new', { date: noticeDay(n.at) })}
              </span>
            </span>
            <span className="row acc-row">
              {href && (
                <Link
                  className="btn btn-line btn-sm"
                  href={href}
                  aria-label={`${t('open')}: ${title}`}
                >
                  {t('open')}
                </Link>
              )}
              {!n.readAt && (
                <form action={readNoticeAction.bind(null, n.id)}>
                  <button
                    type="submit"
                    className="btn btn-teal btn-sm"
                    aria-label={`${t('markRead')}: ${title}`}
                  >
                    {t('markRead')}
                  </button>
                </form>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const SHOWN = 3;

/** On her account, above everything else, while something from Maskan is unread. */
export async function UnreadNotices({ memberId }: { memberId: string }) {
  await connection();
  const unread = await getUnreadNotices(memberId);
  if (unread.length === 0) return null;
  const t = await getTranslations('account.notices');
  return (
    <section className="card acc-card" aria-labelledby="notices-title">
      <div className="acc-h">
        <h2 className="h4" id="notices-title">
          {t('title')}
        </h2>
        <span className="acc-n gold" role="status">
          <span aria-hidden="true">{unread.length}</span>
          <span className="sr-only">{t('count', { count: unread.length })}</span>
        </span>
      </div>
      <NoticeList notices={unread.slice(0, SHOWN)} />
      <div>
        <Link className="link" href={routes.accountNotices}>
          {t('all')}
        </Link>
      </div>
    </section>
  );
}

/** On Home: one line, so she does not have to open her account to know. */
export async function NoticesBanner({ memberId }: { memberId: string }) {
  await connection();
  const unread = await getUnreadNotices(memberId);
  if (unread.length === 0) return null;
  const t = await getTranslations('account.notices');
  return (
    <section className="card" role="status">
      <p className="strong">{t('count', { count: unread.length })}</p>
      <div>
        <Link className="btn btn-line btn-sm" href={routes.accountNotices}>
          {t('readThem')}
        </Link>
      </div>
    </section>
  );
}
