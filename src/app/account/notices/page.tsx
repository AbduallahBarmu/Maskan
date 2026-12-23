import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { noticeDay, NoticeList } from '@/features/account/Notices';
import { NewsSeen } from '@/features/news/NewsSeen';
import { NewsEntry } from '@/features/news/NewsViews';
import { routes } from '@/lib/routes';
import { getNews } from '@/server/services/news';
import { getNotices } from '@/server/services/notices';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account.notices');
  return { title: t('title') };
}

/**
 * Everything Maskan told her, newest first: what is for her alone, and the news. Open to an
 * account on hold or closed too.
 */
async function Notices({ searchParams }: PageProps<'/account/notices'>) {
  const member = await getCurrentMember();
  const t = await getTranslations('account.notices');
  const tn = await getTranslations('account.news');
  const { tab } = await searchParams;
  const [notices, news] = await Promise.all([getNotices(member.id), getNews(member, new Date())]);
  const unread = notices.filter((n) => !n.readAt).length;
  const unreadNews = news.filter((n) => n.unread);
  // From the bell: straight to what is new. What concerns her alone comes first.
  const showNews = tab === 'news' || (tab === undefined && unread === 0 && unreadNews.length > 0);
  const tabs = [
    { id: 'you', href: `${routes.accountNotices}?tab=you`, count: unread, on: !showNews },
    { id: 'news', href: routes.accountNews, count: unreadNews.length, on: showNews },
  ] as const;
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>
          <nav aria-label={tn('tabs')} className="row" style={{ gap: 8 }}>
            {tabs.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className={item.on ? 'chip on' : 'chip'}
                aria-current={item.on ? 'page' : undefined}
              >
                {tn(`tab.${item.id}`, { count: item.count })}
              </Link>
            ))}
          </nav>
          <p>{showNews ? tn('intro') : t('intro')}</p>
          <section
            className="card acc-card"
            aria-label={showNews ? tn('tab.news', { count: 0 }) : t('title')}
          >
            {showNews ? (
              news.length === 0 ? (
                <p className="muted">{tn('empty')}</p>
              ) : (
                <ul className="acc-todos">
                  {news.map((n) => (
                    <li key={n.id}>
                      <NewsEntry
                        title={n.title}
                        body={n.body}
                        unread={n.unread}
                        when={
                          n.unread
                            ? t('new', { date: noticeDay(n.startsAt) })
                            : noticeDay(n.startsAt)
                        }
                      />
                    </li>
                  ))}
                </ul>
              )
            ) : notices.length === 0 ? (
              <p className="muted">{t('empty')}</p>
            ) : (
              <NoticeList notices={notices} />
            )}
          </section>
          {showNews && <NewsSeen ids={unreadNews.map((n) => n.id)} />}
          <Link className="link" href={routes.account}>
            {t('back')}
          </Link>
        </div>
      </main>
    </SiteShell>
  );
}

export default function NoticesPage(props: PageProps<'/account/notices'>) {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <Notices {...props} />
    </Suspense>
  );
}
