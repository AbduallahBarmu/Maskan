'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

const icons = {
  overview: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  reports: <path d="M6 21V4h11l-2 4 2 4H6" />,
  verifications: (
    <>
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  listings: (
    <>
      <path d="M6 21V4h12v17M3 21h18" />
      <circle cx="14.5" cy="12.5" r=".8" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="9" r="3.5" />
      <path d="M3 20c.7-3.5 3-5 6-5s5.3 1.5 6 5" />
      <path d="M16 5.5a3 3 0 0 1 0 6M18 15c1.6.6 2.6 2 3 5" />
    </>
  ),
  bookings: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  content: (
    <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
  ),
  plans: (
    <>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  appeals: <path d="M19 12H5M11 6l-6 6 6 6" />,
  requests: <path d="M4 5h16v11H9l-5 4zM12 8v3M12 13.2v.1" />,
  audit: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  rules: <path d="M4 6h16M7 12h10M10 18h4" />,
} satisfies Record<string, ReactNode>;

type Key = keyof typeof icons;

interface Item {
  key: Key;
  href: string;
  count?: number;
  urgent?: boolean;
}

/** The console's sidebar; on a phone it scrolls sideways (design's admin board). */
export function AdminNav({
  admin,
  counts,
}: {
  /** Admins also see requests, the audit log and the rules. */
  admin: boolean;
  counts: Partial<Record<Key, { n: number; urgent?: boolean }>>;
}) {
  const t = useTranslations('admin.nav');
  const path = usePathname();
  const item = (key: Key, href: string): Item => ({
    key,
    href,
    count: counts[key]?.n,
    urgent: counts[key]?.urgent,
  });
  const groups: Array<{ label?: 'records' | 'settings'; items: Item[] }> = [
    {
      items: [
        item('overview', '/admin'),
        item('reports', '/admin/reports'),
        item('verifications', '/admin/verifications'),
        item('listings', '/admin/listings'),
        item('users', '/admin/users'),
        item('bookings', '/admin/bookings'),
        item('content', '/admin/content'),
        ...(admin ? [item('requests', '/admin/requests')] : []),
      ],
    },
    {
      label: 'records',
      items: [
        item('plans', '/admin/plans'),
        item('appeals', '/admin/appeals'),
        ...(admin ? [item('audit', '/admin/audit')] : []),
      ],
    },
    ...(admin ? [{ label: 'settings' as const, items: [item('rules', '/admin/rules')] }] : []),
  ];
  const isOn = (href: string) => (href === '/admin' ? path === href : path.startsWith(href));
  return (
    <div className="side-nav scroll-x">
      {groups.map((group, i) => (
        <div key={group.label ?? 'main'} style={{ display: 'contents' }}>
          {i > 0 && <div className="side-gap" aria-hidden="true" />}
          {group.label && <div className="side-lbl">{t(group.label)}</div>}
          {group.items.map(({ key, href, count, urgent }) => (
            <Link
              key={key}
              href={href}
              className={isOn(href) ? 'nav-i on' : 'nav-i'}
              aria-current={isOn(href) ? 'page' : undefined}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {icons[key]}
              </svg>
              <span>{t(key)}</span>
              {count ? (
                <span className={urgent ? 'cnt urg' : 'cnt'} aria-label={t('waiting', { count })}>
                  {count}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
