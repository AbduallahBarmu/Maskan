import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { routes } from '@/lib/routes';
import { getThreads } from '@/server/services/messages';
import { getCurrentMember } from '@/server/services/session';
import { LiveRefresh } from './LiveRefresh';

/** Her chats, newest first: stays, plans and events. */
export async function Inbox() {
  await connection();
  const now = new Date();
  const t = await getTranslations('messages');
  const member = await getCurrentMember();
  const threads = await getThreads(member.id, now);

  if (threads.length === 0) {
    return (
      <div className="col-l">
        <LiveRefresh />
        <div className="narrow card">
          <h1 className="t">{t('emptyTitle')}</h1>
          <p>{t('emptyBody')}</p>
          <div className="row">
            <Link className="btn btn-teal" href={routes.search}>
              {t('searchStays')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="col-l">
      <LiveRefresh />
      <div className="narrow col">
        <section className="card" aria-labelledby="inbox-title">
          <h1 className="t2" id="inbox-title">
            {t('title')}
          </h1>
          {threads.map(({ thread, name, photo, last, unread }) => {
            const preview = !last
              ? t('noMessages')
              : last.senderId === member.id
                ? t('you', { text: last.body })
                : last.body;
            return (
              <div key={thread.id} className="li">
                <div className="row" style={{ flex: 1, minWidth: 200, flexWrap: 'nowrap' }}>
                  <Avatar name={name} photo={photo} verified />
                  <div className="col-s" style={{ gap: 0, minWidth: 0 }}>
                    <span className="strong nm">{name}</span>
                    <span
                      className="muted"
                      style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {unread > 0 ? `${t('newCount', { count: unread })} · ${preview}` : preview}
                    </span>
                  </div>
                </div>
                <Link
                  className={unread > 0 ? 'btn btn-teal' : 'btn btn-line'}
                  href={routes.thread(thread.id)}
                  aria-label={t('openLabel', { name })}
                >
                  {t('open')}
                </Link>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

export async function InboxSkeleton() {
  const t = await getTranslations('messages');
  return (
    <div className="col-l">
      <div className="narrow col">
        <div className="card" role="status">
          <span className="muted">{t('loading')}</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className="col-s">
              <div className="skel" />
              <div className="skel" style={{ width: '65%' }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
