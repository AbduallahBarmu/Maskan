'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { routes } from '@/lib/routes';

const items = [
  { key: 'today', href: routes.hosting },
  { key: 'calendar', href: routes.hostingCalendar },
  { key: 'listings', href: routes.hostingListings },
  { key: 'reviews', href: routes.hostingReviews },
] as const;

/** Today, Calendar, Listings, Reviews. The current page is marked for screen readers. */
export function HostingNav() {
  const t = useTranslations('hosting.nav');
  const path = usePathname();
  return (
    <nav aria-label={t('label')} className="row scroll-x" style={{ flexWrap: 'nowrap' }}>
      {items.map((item) => {
        const current =
          item.href === routes.hosting ? path === item.href : path.startsWith(item.href);
        return (
          <Link
            key={item.key}
            href={item.href}
            className={current ? 'btn btn-teal btn-sm' : 'btn btn-line btn-sm'}
            aria-current={current ? 'page' : undefined}
          >
            {t(item.key)}
          </Link>
        );
      })}
    </nav>
  );
}
