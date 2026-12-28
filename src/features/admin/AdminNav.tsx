'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { BranchedMenu, type BranchedMenuItem } from './BranchedMenu';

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
  flagged: (
    <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
  ),
  posts: (
    <>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  requests: <path d="M4 5h16v11H9l-5 4zM12 8v3M12 13.2v.1" />,
  audit: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  rules: <path d="M4 6h16M7 12h10M10 18h4" />,
  staff: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <circle cx="12" cy="11" r="2.2" />
      <path d="M8 17c.6-2 2-3 4-3s3.4 1 4 3M9 3v4M15 3v4" />
    </>
  ),
  announcements: (
    <>
      <path d="M4 10v4h3l8 4V6l-8 4z" />
      <path d="M18 9.5a3.5 3.5 0 0 1 0 5M8 14l1.5 5" />
    </>
  ),
  roles: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type NavKey = keyof typeof icons;

const sections = [
  {
    label: 'queues',
    keys: ['reports', 'verifications', 'listings', 'posts', 'flagged', 'requests'],
  },
  { label: 'lookUp', keys: ['users', 'bookings', 'audit'] },
  { label: 'manage', keys: ['announcements', 'rules', 'staff', 'roles'] },
] as const satisfies ReadonlyArray<{ label: string; keys: readonly NavKey[] }>;

/** The console's sidebar, a menu that branches; on a phone it is a strip that scrolls sideways. */
export function AdminNav({
  open,
  counts,
}: {
  /** The parts she may open, by her role's permissions. */
  open: NavKey[];
  counts: Partial<Record<NavKey, { n: number; urgent?: boolean }>>;
}) {
  const t = useTranslations('admin.nav');
  const path = usePathname();
  const waiting = (n: number, urgent?: boolean) => ({
    n,
    urgent,
    label: t('waiting', { count: n }),
  });
  const row = (key: NavKey) => {
    const href = key === 'overview' ? '/admin' : `/admin/${key}`;
    return {
      key,
      label: t(key),
      href,
      active: key === 'overview' ? path === href : path.startsWith(href),
      count: waiting(counts[key]?.n ?? 0, counts[key]?.urgent),
      icon: (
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
      ),
    };
  };
  const items: BranchedMenuItem[] = [row('overview')];
  for (const { label, keys } of sections) {
    const children = keys.filter((key) => open.includes(key)).map(row);
    if (children.length === 0) continue;
    items.push({
      key: label,
      label: t(`group.${label}`),
      children,
      // Shown while the section is folded, so waiting work stays in sight.
      count: waiting(
        children.reduce((sum, kid) => sum + kid.count.n, 0),
        children.some((kid) => kid.count.n > 0 && kid.count.urgent),
      ),
    });
  }
  return (
    <div className="side-nav scroll-x">
      <BranchedMenu items={items} />
    </div>
  );
}
