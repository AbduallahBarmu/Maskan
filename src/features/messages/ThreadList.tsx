import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { MASKAN_SENDER } from '@/lib/message-rules';
import { routes } from '@/lib/routes';
import { getThreads } from '@/server/services/messages';
import { getCurrentMember } from '@/server/services/session';
import { LiveRefresh } from './LiveRefresh';
import { ThreadRows, type ThreadRow } from './ThreadRows';
import { listTime } from './time';

/**
 * The left pane: her chats, newest first, with search. It sits in the Messages layout, so
 * it stays on screen while she moves between chats; LiveRefresh keeps it and the open
 * chat up to date.
 */
export async function ThreadList() {
  await connection();
  const now = new Date();
  const t = await getTranslations('messages');
  const member = await getCurrentMember();
  const threads = await getThreads(member.id, now);

  const rows: ThreadRow[] = threads.map(
    ({ thread, name, photo, last, unread, faces, lastFrom }) => {
      let preview = t('noMessages');
      if (last) {
        preview =
          last.senderId === member.id
            ? t('you', { text: last.body })
            : last.senderId === MASKAN_SENDER
              ? t('from', { name: t('fromMaskan'), text: last.body })
              : lastFrom
                ? t('from', { name: lastFrom, text: last.body })
                : last.body;
      }
      let time = '';
      if (last) {
        const ago = listTime(last.sentAt, now);
        time =
          ago.kind === 'text'
            ? ago.text
            : ago.kind === 'minutes' || ago.kind === 'hours'
              ? t(`ago.${ago.kind}`, { count: ago.count })
              : t(`ago.${ago.kind}`);
      }
      return {
        id: thread.id,
        href: routes.thread(thread.id),
        name,
        photo,
        faces: thread.kind === 'stay' ? undefined : faces,
        preview,
        time,
        unread,
      };
    },
  );

  return (
    <section className="mx-list" aria-label={t('listLabel')}>
      <LiveRefresh />
      <div className="mx-lhead">
        <h1 className="mx-h">{t('title')}</h1>
      </div>
      {rows.length === 0 ? (
        <div className="mx-none">
          <h2 className="t2">{t('emptyTitle')}</h2>
          <p>{t('emptyBody')}</p>
          <div>
            <Link className="btn btn-teal" href={routes.search}>
              {t('searchStays')}
            </Link>
          </div>
        </div>
      ) : (
        <ThreadRows rows={rows} />
      )}
    </section>
  );
}

/** While her chats load: the pane with its heading and grey rows. */
export async function ThreadListSkeleton() {
  const t = await getTranslations('messages');
  return (
    <section className="mx-list" aria-label={t('listLabel')} aria-busy="true">
      <div className="mx-lhead">
        <h1 className="mx-h">{t('title')}</h1>
      </div>
      <div className="mx-rows" role="status">
        <span className="sr-only">{t('loading')}</span>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mx-row" aria-hidden="true">
            <span className="av skel" />
            <span className="col-s" style={{ gap: 6 }}>
              <span className="skel" />
              <span className="skel" style={{ width: '65%' }} />
            </span>
            <span />
          </div>
        ))}
      </div>
    </section>
  );
}
