import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Icon, type IconName } from '@/components/Icon';
import { routes } from '@/lib/routes';

const links: {
  key: 'today' | 'listings' | 'calendar' | 'reviews';
  href: string;
  icon: IconName;
}[] = [
  { key: 'today', href: routes.hosting, icon: 'bell' },
  { key: 'listings', href: routes.hostingListings, icon: 'home' },
  { key: 'calendar', href: routes.hostingCalendar, icon: 'calendar' },
  { key: 'reviews', href: routes.hostingReviews, icon: 'star' },
];

/** Her hosting, inside her account: the way into each part, and how many requests wait. */
export async function HostingLinks({
  waiting,
  hasListings,
}: {
  waiting: number;
  hasListings: boolean;
}) {
  const t = await getTranslations('account.hostingSection');
  return (
    <section className="card acc-card" aria-labelledby="hosting-section">
      <h2 className="h4" id="hosting-section">
        {t('title')}
      </h2>
      {!hasListings && <p className="muted">{t('noListings')}</p>}
      <ul className="acc-links">
        {links.map((link) => (
          <li key={link.key}>
            <Link href={link.href}>
              <Icon name={link.icon} size={20} />
              {t(`links.${link.key}`)}
              {link.key === 'today' && waiting > 0 && (
                <span className="acc-n gold">
                  <span aria-hidden="true">{waiting}</span>
                  <span className="sr-only">{t('waiting', { count: waiting })}</span>
                </span>
              )}
              <span className="acc-go">
                <Icon name="chevron" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
